"""比赛：CRUD、报名、参赛名单、榜单、成绩导出。"""


import csv
import io
from datetime import UTC, datetime
from urllib.parse import quote

from fastapi import APIRouter, Depends, Query, Response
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
)
from ..schemas import ContestPayload, ParticipantsPayload
from ..security import admin_required, current_user, optional_user
from ..serializers import (
    contest_detail,
    contest_dict,
    contest_problem_ids,
    user_dict,
)
from ..services.scoring import contest_rank

router = APIRouter(prefix="/api/contests", tags=["contests"])

ALLOWED_FORMATS = {"ioi", "acm", "oi"}
ALLOWED_LANGUAGES = {"cpp14", "python3"}


def _parse_dt(value: str | None, field: str) -> datetime | None:
    if value in (None, ""):
        return None
    try:
        parsed = datetime.fromisoformat(str(value).strip().replace("Z", "+00:00"))
    except ValueError as exc:
        raise ApiError(f"{field} 时间格式无效") from exc
    if parsed.tzinfo is not None:
        parsed = parsed.astimezone(UTC).replace(tzinfo=None)
    return parsed


def _page_args(page: int, page_size: int) -> tuple[int, int]:
    return max(1, page), max(1, min(page_size, 100))


@router.get("")
def list_contests(
    db=Depends(get_db),
    user: User | None = Depends(optional_user),
    page: int = Query(1),
    pageSize: int = Query(10),
    status: str = Query(""),
):
    page, page_size = _page_args(page, pageSize)
    rows = db.execute(select(Contest)).scalars().all()
    if status:
        if status not in {"upcoming", "running", "ended"}:
            raise ApiError("比赛状态筛选值无效")
        rows = [contest for contest in rows if contest.status == status]
    rows.sort(key=lambda item: (item.start_time, item.id), reverse=True)
    total = len(rows)
    items = rows[(page - 1) * page_size: (page - 1) * page_size + page_size]
    return ok(
        {
            "items": [contest_dict(contest, db, user) for contest in items],
            "total": total,
            "page": page,
            "pageSize": page_size,
        }
    )


@router.get("/{contest_id}")
def get_contest(
    contest_id: int,
    db=Depends(get_db),
    user: User | None = Depends(optional_user),
):
    contest = db.get(Contest, contest_id)
    if contest is None:
        raise ApiError("比赛不存在", 404, 404)
    return ok(contest_detail(contest, db, user))


@router.get("/{contest_id}/rank")
def get_rank(contest_id: int, db=Depends(get_db)):
    contest = db.get(Contest, contest_id)
    if contest is None:
        raise ApiError("比赛不存在", 404, 404)
    return ok(contest_rank(db, contest))


def _set_problems(db, contest_id: int, problem_ids: list[int]) -> None:
    normalized: list[int] = []
    for raw in problem_ids:
        try:
            value = int(raw)
        except (TypeError, ValueError) as exc:
            raise ApiError("题目 ID 无效") from exc
        if value not in normalized:
            normalized.append(value)
    if normalized:
        found = {
            problem_id
            for (problem_id,) in db.execute(
                select(Problem.id).where(Problem.id.in_(normalized))
            ).all()
        }
        missing = [value for value in normalized if value not in found]
        if missing:
            raise ApiError(f"题目不存在: {', '.join(map(str, missing))}")
    db.query(ContestProblem).filter(ContestProblem.contest_id == contest_id).delete()
    for index, problem_id in enumerate(normalized):
        db.add(ContestProblem(contest_id=contest_id, problem_id=problem_id, ordinal=index))


def _apply(contest: Contest, payload: ContestPayload, creating: bool = False) -> None:
    data = payload.model_dump()
    provided = set(data) if creating else set(payload.model_fields_set)

    def wants(key: str) -> bool:
        return creating or key in provided

    if wants("title"):
        title = str(data.get("title") or "").strip()
        if not title:
            raise ApiError("比赛标题不能为空")
        contest.title = title[:200]
    if wants("description"):
        contest.description = str(data.get("description") or "")
    if wants("startTime"):
        contest.start_time = _parse_dt(data.get("startTime"), "开始")
    if wants("endTime"):
        contest.end_time = _parse_dt(data.get("endTime"), "结束")
    if contest.start_time is None or contest.end_time is None:
        raise ApiError("必须设置比赛开始和结束时间")
    if contest.end_time <= contest.start_time:
        raise ApiError("结束时间必须晚于开始时间")
    if wants("format"):
        contest.format = str(data.get("format") or "ioi").lower()
        if contest.format not in ALLOWED_FORMATS:
            raise ApiError("不支持的比赛赛制")
    if wants("languages"):
        languages = data.get("languages") or []
        if not isinstance(languages, list) or any(not isinstance(item, str) for item in languages):
            raise ApiError("语言列表格式无效")
        if any(item not in ALLOWED_LANGUAGES for item in languages):
            raise ApiError("语言列表包含不支持的语言")
        contest.set_languages(languages)
    if wants("freezeAt"):
        contest.freeze_at = _parse_dt(data.get("freezeAt"), "封榜")
        if contest.freeze_at and not (contest.start_time <= contest.freeze_at < contest.end_time):
            raise ApiError("封榜时间必须位于比赛开始与结束之间")
    if wants("announcement"):
        contest.announcement = str(data.get("announcement") or "")


@router.post("")
def create_contest(
    payload: ContestPayload,
    _admin: User = Depends(admin_required),
    db=Depends(get_db),
):
    contest = Contest(title="", start_time=None, end_time=None)  # type: ignore[arg-type]
    _apply(contest, payload, creating=True)
    db.add(contest)
    db.flush()
    if payload.problemIds:
        _set_problems(db, contest.id, payload.problemIds)
    db.commit()
    return ok(contest_detail(contest, db), "创建成功")


@router.put("/{contest_id}")
def update_contest(
    contest_id: int,
    payload: ContestPayload,
    _admin: User = Depends(admin_required),
    db=Depends(get_db),
):
    contest = db.get(Contest, contest_id)
    if contest is None:
        raise ApiError("比赛不存在", 404, 404)
    _apply(contest, payload)
    if "problemIds" in payload.model_fields_set:
        _set_problems(db, contest.id, payload.problemIds)
    db.commit()
    return ok(contest_detail(contest, db), "更新成功")


@router.delete("/{contest_id}")
def delete_contest(
    contest_id: int,
    _admin: User = Depends(admin_required),
    db=Depends(get_db),
):
    contest = db.get(Contest, contest_id)
    if contest is None:
        raise ApiError("比赛不存在", 404, 404)
    referenced = db.execute(
        select(Submission.id).where(Submission.contest_id == contest_id).limit(1)
    ).first()
    if referenced:
        raise ApiError("比赛已有提交记录，不能删除", 409, 409)
    db.query(ContestProblem).filter(ContestProblem.contest_id == contest_id).delete()
    db.query(ContestParticipant).filter(ContestParticipant.contest_id == contest_id).delete()
    db.delete(contest)
    db.commit()
    return ok(None, "删除成功")


@router.get("/{contest_id}/participants")
def list_participants(
    contest_id: int,
    _admin: User = Depends(admin_required),
    db=Depends(get_db),
):
    contest = db.get(Contest, contest_id)
    if contest is None:
        raise ApiError("比赛不存在", 404, 404)
    rows = (
        db.execute(
            select(ContestParticipant).where(ContestParticipant.contest_id == contest_id)
        )
        .scalars()
        .all()
    )
    users = [db.get(User, row.user_id) for row in rows]
    return ok([user_dict(user) for user in users if user is not None])


@router.post("/{contest_id}/participants")
def add_participants(
    contest_id: int,
    payload: ParticipantsPayload,
    _admin: User = Depends(admin_required),
    db=Depends(get_db),
):
    contest = db.get(Contest, contest_id)
    if contest is None:
        raise ApiError("比赛不存在", 404, 404)
    added = 0
    for raw in payload.userIds:
        try:
            user_id = int(raw)
        except (TypeError, ValueError) as exc:
            raise ApiError("用户 ID 无效") from exc
        if db.get(User, user_id) is None:
            raise ApiError(f"用户不存在: {user_id}", 404, 404)
        exists = db.execute(
            select(ContestParticipant.id).where(
                ContestParticipant.contest_id == contest_id,
                ContestParticipant.user_id == user_id,
            )
        ).first()
        if exists:
            continue
        db.add(ContestParticipant(contest_id=contest_id, user_id=user_id))
        added += 1
    db.commit()
    return ok({"added": added}, f"已添加 {added} 名参赛者")


@router.delete("/{contest_id}/participants/{user_id}")
def remove_participant(
    contest_id: int,
    user_id: int,
    _admin: User = Depends(admin_required),
    db=Depends(get_db),
):
    contest = db.get(Contest, contest_id)
    if contest is None:
        raise ApiError("比赛不存在", 404, 404)
    row = db.execute(
        select(ContestParticipant).where(
            ContestParticipant.contest_id == contest_id,
            ContestParticipant.user_id == user_id,
        )
    ).scalar_one_or_none()
    if row is None:
        return ok(None, "该用户不在参赛名单中")
    has_submission = db.execute(
        select(Submission.id)
        .where(Submission.contest_id == contest_id, Submission.user_id == user_id)
        .limit(1)
    ).first()
    if has_submission:
        raise ApiError("该用户已有比赛提交，不能移除参赛资格", 409, 409)
    db.delete(row)
    db.commit()
    return ok(None, "已移除")


@router.post("/{contest_id}/register")
def register_contest(
    contest_id: int,
    user: User = Depends(current_user),
    db=Depends(get_db),
):
    contest = db.get(Contest, contest_id)
    if contest is None:
        raise ApiError("比赛不存在", 404, 404)
    if contest.status != "running":
        raise ApiError("比赛不在进行中，无法报名", 409, 409)
    exists = db.execute(
        select(ContestParticipant.id).where(
            ContestParticipant.contest_id == contest_id,
            ContestParticipant.user_id == user.id,
        )
    ).first()
    if exists is None:
        db.add(ContestParticipant(contest_id=contest_id, user_id=user.id))
        db.commit()
    return ok({"registered": True}, "报名成功")


@router.get("/{contest_id}/export.csv")
def export_csv(
    contest_id: int,
    _admin: User = Depends(admin_required),
    db=Depends(get_db),
):
    contest = db.get(Contest, contest_id)
    if contest is None:
        raise ApiError("比赛不存在", 404, 404)
    data = contest_rank(db, contest)
    problem_ids = contest_problem_ids(db, contest_id)

    output = io.StringIO()
    writer = csv.writer(output)
    header = ["排名", "用户名", "昵称", "姓名", "学号", "班级", "总分", "通过题数"]
    for index, _ in enumerate(problem_ids):
        letter = chr(65 + index) if index < 26 else f"P{index + 1}"
        header.extend([f"{letter}得分", f"{letter}提交次数"])
    writer.writerow(header)

    for row in data["rows"]:
        user = db.get(User, row["userId"])
        line = [
            row["rank"],
            row["username"],
            row["nickname"],
            user.real_name if user else "",
            user.student_no if user else "",
            user.class_name if user else "",
            row["totalScore"],
            row["solvedCount"],
        ]
        for cell in row["cells"]:
            line.extend([cell["score"], cell["attempts"]])
        writer.writerow(line)

    filename = quote(f"{contest.title or 'contest'}-{contest.id}.csv")
    return Response(
        content="\ufeff" + output.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{filename}"},
    )
