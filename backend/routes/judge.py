"""提交评测：校验 -> 落库 -> 触发 QWOI（GitHub Actions 或本地）。"""


import base64
import binascii
import secrets
from datetime import timedelta

from fastapi import APIRouter, Depends, Request
from sqlalchemy import select

from ..db import get_db
from ..errors import ApiError, ok
from ..models import (
    Contest,
    ContestParticipant,
    ContestProblem,
    Problem,
    Submission,
    User,
    utcnow,
)
from ..schemas import JudgeSubmitPayload
from ..security import current_user
from ..services.judge import LANG_TO_QWOI, JudgeEngine, JudgeError, fail_submission

router = APIRouter(prefix="/api/judge", tags=["judge"])

LANGUAGE_ALIASES = {
    "cpp14": "cpp14",
    "cpp": "cpp14",
    "cpp17": "cpp14",
    "python3": "python3",
    "py": "python3",
    "python": "python3",
}


def _check_contest(db, contest_id: int, problem: Problem, user: User, language: str) -> Contest:
    contest = db.get(Contest, contest_id)
    if contest is None:
        raise ApiError("比赛不存在", 404, 404)
    if contest.status != "running":
        raise ApiError("比赛不在进行中，无法提交", 409, 409)
    linked = db.execute(
        select(ContestProblem.id).where(
            ContestProblem.contest_id == contest_id,
            ContestProblem.problem_id == problem.id,
        )
    ).first()
    if linked is None:
        raise ApiError("该题目不属于这场比赛", 400)
    registered = db.execute(
        select(ContestParticipant.id).where(
            ContestParticipant.contest_id == contest_id,
            ContestParticipant.user_id == user.id,
        )
    ).first()
    has_list = db.execute(
        select(ContestParticipant.id)
        .where(ContestParticipant.contest_id == contest_id)
        .limit(1)
    ).first()
    if has_list and registered is None:
        raise ApiError("你不在本场比赛的参赛名单中，请先报名", 403, 403)
    if contest.languages and language not in contest.languages:
        raise ApiError("本场比赛不允许使用该语言", 403, 403)
    return contest


@router.post("/submissions")
def submit(
    payload: JudgeSubmitPayload,
    request: Request,
    db=Depends(get_db),
    user: User = Depends(current_user),
):
    settings = request.app.state.settings
    if not settings.judge_enabled:
        raise ApiError("评测服务暂未开放", 503, 503)

    problem = db.get(Problem, payload.problemId)
    if problem is None:
        raise ApiError("题目不存在", 404, 404)

    language = LANGUAGE_ALIASES.get(str(payload.language or "").strip().lower())
    if language is None:
        raise ApiError("不支持的语言")
    if problem.languages and language not in problem.languages:
        raise ApiError("这道题不支持该语言", 400)

    contest = None
    if payload.contestId not in (None, 0):
        contest = _check_contest(db, payload.contestId, problem, user, language)

    try:
        raw = base64.b64decode(payload.source_content or "", validate=True)
    except (binascii.Error, ValueError) as exc:
        raise ApiError("源码不是合法的 base64") from exc
    if not raw:
        raise ApiError("源码为空")
    if len(raw) > settings.max_source_bytes:
        raise ApiError(
            f"源码超过大小限制（{settings.max_source_bytes} 字节）", 413, 413
        )
    try:
        code = raw.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise ApiError("源码必须是 UTF-8 文本") from exc

    # 简单频控：同一用户两次提交之间至少间隔 N 秒
    if settings.min_submit_interval > 0:
        recent = (
            db.execute(
                select(Submission)
                .where(Submission.user_id == user.id)
                .order_by(Submission.id.desc())
                .limit(1)
            )
            .scalars()
            .first()
        )
        if recent and recent.created_at:
            delta = utcnow() - recent.created_at
            if delta < timedelta(seconds=settings.min_submit_interval):
                raise ApiError("提交过于频繁，请稍后再试", 429, 429)

    submission = Submission(
        external_id=secrets.token_hex(16),
        problem_id=problem.id,
        contest_id=contest.id if contest else None,
        user_id=user.id,
        language=language,
        qwoi_lang=LANG_TO_QWOI[language],
        code=code,
        status="pending",
    )
    db.add(submission)
    db.commit()

    engine = JudgeEngine(settings, request.app.state.db)
    try:
        engine.dispatch(submission, problem)
    except JudgeError as exc:
        fail_submission(db, submission, str(exc))
        raise ApiError(str(exc), 502, 502) from exc

    return ok(
        {
            "submissionId": submission.id,
            "status": submission.status,
            "statusUrl": f"/api/judge/submissions/{submission.id}/status",
            "resultFileUrl": f"/api/judge/submissions/{submission.id}/result",
        },
        "提交成功",
    )
