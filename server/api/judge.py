import base64
import binascii
import uuid

from flask import Blueprint, Response, current_app, request
from flask_jwt_extended import get_jwt_identity, verify_jwt_in_request

from ..extensions import db
from ..languages import FRONTEND_TO_QWOI, QWOI_TO_FRONTEND
from ..models import Contest, ContestParticipant, ContestProblem, Problem, Submission, User
from ..utils import ApiError, current_user, ok, utcnow
from ..services.github_client import GitHubClient, GitHubError

bp = Blueprint("judge", __name__, url_prefix="/api/judge")


def _normalize_language(value):
    value = str(value or "").strip()
    if value in QWOI_TO_FRONTEND:
        return QWOI_TO_FRONTEND[value], value
    if value in FRONTEND_TO_QWOI:
        return value, FRONTEND_TO_QWOI[value]
    raise ApiError("不支持的语言: " + value)


def _check_contest(contest_id, problem, user, language):
    contest = db.session.get(Contest, contest_id)
    if contest is None:
        raise ApiError("比赛不存在", 1, 404)
    if contest.status != "running":
        raise ApiError("比赛不在进行中，无法提交")
    if ContestProblem.query.filter_by(contest_id=contest_id, problem_id=problem.id).first() is None:
        raise ApiError("该题目不属于这场比赛")
    registration_count = ContestParticipant.query.filter_by(contest_id=contest_id).count()
    if registration_count and ContestParticipant.query.filter_by(
        contest_id=contest_id, user_id=user.id
    ).first() is None:
        raise ApiError("你不在本场比赛的参赛名单中", 403, 403)
    if contest.languages and language not in contest.languages:
        raise ApiError("本场比赛不允许使用该语言")
    return contest


def _can_view(sub):
    verify_jwt_in_request()
    try:
        user_id = int(get_jwt_identity())
    except (TypeError, ValueError):
        return False
    if sub.user_id == user_id:
        return True
    user = db.session.get(User, user_id)
    return bool(user and user.role == "admin")


@bp.post("/submissions")
def create_submission():
    user = current_user()
    data = request.get_json(silent=True) or {}
    try:
        problem_id = int(data.get("problemId"))
    except (TypeError, ValueError):
        raise ApiError("problemId 无效")
    problem = db.session.get(Problem, problem_id)
    if problem is None:
        raise ApiError("题目不存在", 1, 404)

    language, qwoi_lang = _normalize_language(data.get("language"))
    if not problem.languages or language not in problem.languages:
        raise ApiError("这道题不支持该语言")
    contest = None
    if data.get("contestId") not in (None, "", 0):
        try:
            contest = _check_contest(int(data["contestId"]), problem, user, language)
        except (TypeError, ValueError):
            raise ApiError("contestId 无效")

    encoded = str(data.get("source_content") or "")
    try:
        raw = base64.b64decode(encoded, validate=True)
    except (binascii.Error, ValueError):
        raise ApiError("源码不是合法的 base64")
    if not raw:
        raise ApiError("源码为空")
    if len(raw) > int(current_app.config["MAX_SOURCE_BYTES"]):
        raise ApiError("源码超过大小限制")
    try:
        code = raw.decode("utf-8")
    except UnicodeDecodeError:
        raise ApiError("源码必须是 UTF-8 文本")
    if not problem.task_key or not problem.task_key.replace("_", "").replace("-", "").isalnum():
        raise ApiError("题目 task 配置无效", 1, 409)

    sub = Submission(
        external_id=uuid.uuid4().hex,
        problem_id=problem.id,
        contest_id=contest.id if contest else None,
        user_id=user.id,
        language=language,
        qwoi_lang=qwoi_lang,
        code=code,
        status="pending",
    )
    db.session.add(sub)
    db.session.commit()
    if not current_app.config.get("JUDGE_ENABLED"):
        sub.status = "system_error"
        sub.verdict = "IE"
        sub.error_message = "评测服务已关闭"
        db.session.commit()
    else:
        try:
            token = current_app.config.get("GITHUB_TOKEN")
            if not token:
                raise GitHubError("服务端未配置 GitHub token", 0)
            payload = {
                "event_type": "judge",
                "client_payload": {
                    "lang": qwoi_lang,
                    "task": problem.task_key,
                    "player": "u" + str(user.id),
                    "source_content": encoded,
                    "submission_id": sub.external_id,
                    "problem_repo": current_app.config["PROBLEMS_REPO"],
                    "problem_ref": current_app.config.get("QWOI_PROBLEM_REF", "main"),
                },
            }
            GitHubClient(token).dispatch(current_app.config["QWOI_REPO"], payload)
        except GitHubError as exc:
            sub.status = "system_error"
            sub.verdict = "IE"
            sub.error_message = "触发评测失败: " + exc.message[:400]
            sub.judged_at = utcnow()
            db.session.commit()
            raise ApiError("触发评测失败，请稍后重试", 1, 502)

    return ok({
        "submissionId": sub.id,
        "status": sub.status,
        "statusUrl": "/api/judge/submissions/" + str(sub.id) + "/status",
        "resultFileUrl": "/api/judge/submissions/" + str(sub.id) + "/result",
    }, "提交成功")


@bp.get("/submissions/<int:submission_id>/status")
def submission_status(submission_id):
    sub = db.session.get(Submission, submission_id)
    if sub is None:
        raise ApiError("提交不存在", 1, 404)
    if not _can_view(sub):
        raise ApiError("没有权限查看该提交", 403, 403)
    from ..languages import TERMINAL_STATUSES
    progress = 100 if sub.status in TERMINAL_STATUSES else (50 if sub.status == "judging" else 0)
    return ok({"submissionId": sub.id, "status": sub.status, "progress": progress})


@bp.get("/submissions/<int:submission_id>/result")
def submission_result(submission_id):
    sub = db.session.get(Submission, submission_id)
    if sub is None:
        raise ApiError("提交不存在", 1, 404)
    if not _can_view(sub):
        raise ApiError("没有权限查看该提交", 403, 403)
    if not sub.result_json:
        raise ApiError("评测结果尚未生成", 1, 404)
    return Response(sub.result_json, mimetype="application/json")
