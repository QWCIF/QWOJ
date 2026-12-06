import csv
import io
from datetime import datetime, timezone
from urllib.parse import quote

from flask import Blueprint, Response, request
from werkzeug.utils import secure_filename

from ..extensions import db
from ..models import Contest, ContestParticipant, ContestProblem, Problem, User
from ..serializers import contest_detail, contest_dict
from ..services.scoring import contest_rank
from ..utils import ApiError, admin_required, ok, page_args

bp = Blueprint("contests", __name__, url_prefix="/api/contests")
ALLOWED_FORMATS = {"ioi", "acm", "oi"}


def _parse_dt(value):
    if value in (None, ""):
        return None
    try:
        dt = datetime.fromisoformat(str(value).strip().replace("Z", "+00:00"))
    except ValueError:
        raise ApiError("时间格式无效")
    if dt.tzinfo is not None:
        dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def _apply(contest, data, creating=False):
    if "title" in data or creating:
        title = str(data.get("title") or "").strip()
        if not title:
            raise ApiError("比赛标题不能为空")
        contest.title = title[:200]
    if "description" in data:
        contest.description = str(data.get("description") or "")
    if "startTime" in data or creating:
        contest.start_time = _parse_dt(data.get("startTime"))
    if "endTime" in data or creating:
        contest.end_time = _parse_dt(data.get("endTime"))
    if contest.start_time is None or contest.end_time is None:
        raise ApiError("必须设置比赛开始和结束时间")
    if contest.end_time <= contest.start_time:
        raise ApiError("结束时间必须晚于开始时间")
    if "format" in data or creating:
        contest.format = str(data.get("format") or "ioi").lower()
        if contest.format not in ALLOWED_FORMATS:
            raise ApiError("不支持的比赛赛制")
    if "languages" in data or creating:
        languages = data.get("languages") or []
        if not isinstance(languages, list) or any(not isinstance(item, str) for item in languages):
            raise ApiError("语言列表格式无效")
        from ..languages import FRONTEND_TO_QWOI
        if len(set(languages)) != len(languages) or any(item not in FRONTEND_TO_QWOI for item in languages):
            raise ApiError("语言列表包含重复或不支持的语言")
        contest.set_json("languages_json", languages)
    if "freezeAt" in data:
        contest.freeze_at = _parse_dt(data.get("freezeAt"))
        if contest.freeze_at and not (contest.start_time <= contest.freeze_at < contest.end_time):
            raise ApiError("封榜时间必须位于比赛开始与结束之间")


def _set_problems(contest_id, problem_ids):
    if not isinstance(problem_ids, list):
        raise ApiError("problemIds 必须是数组")
    normalized = []
    for raw_id in problem_ids:
        try:
            problem_id = int(raw_id)
        except (TypeError, ValueError):
            raise ApiError("题目 ID 无效")
        if problem_id not in normalized:
            normalized.append(problem_id)
    existing = {p.id for p in Problem.query.filter(Problem.id.in_(normalized)).all()} if normalized else set()
    if existing != set(normalized):
        raise ApiError("题目列表包含不存在的题目")
    ContestProblem.query.filter_by(contest_id=contest_id).delete()
    db.session.add_all([
        ContestProblem(contest_id=contest_id, problem_id=problem_id, ordinal=index)
        for index, problem_id in enumerate(normalized)
    ])


@bp.get("")
def list_contests():
    page, size = page_args(10)
    query = Contest.query.order_by(Contest.start_time.desc(), Contest.id.desc())
    status = request.args.get("status", "").strip()
    items = query.all()
    if status in {"upcoming", "running", "ended"}:
        items = [contest for contest in items if contest.status == status]
    elif status:
        raise ApiError("比赛状态筛选值无效")
    total = len(items)
    start = (page - 1) * size
    return ok({"items": [contest_dict(c) for c in items[start:start + size]], "total": total,
               "page": page, "pageSize": size})


@bp.get("/<int:contest_id>")
def get_contest(contest_id):
    contest = db.session.get(Contest, contest_id)
    if contest is None:
        raise ApiError("比赛不存在", 1, 404)
    return ok(contest_detail(contest))


@bp.get("/<int:contest_id>/rank")
def rank(contest_id):
    data = contest_rank(contest_id)
    if data is None:
        raise ApiError("比赛不存在", 1, 404)
    return ok(data)


@bp.post("")
def create_contest():
    admin_required()
    data = request.get_json(silent=True) or {}
    contest = Contest(title="", start_time=None, end_time=None)
    _apply(contest, data, creating=True)
    db.session.add(contest)
    db.session.flush()
    if "problemIds" in data:
        _set_problems(contest.id, data["problemIds"])
    db.session.commit()
    return ok(contest_detail(contest), "创建成功")


@bp.put("/<int:contest_id>")
def update_contest(contest_id):
    admin_required()
    contest = db.session.get(Contest, contest_id)
    if contest is None:
        raise ApiError("比赛不存在", 1, 404)
    data = request.get_json(silent=True) or {}
    _apply(contest, data)
    if "problemIds" in data:
        _set_problems(contest.id, data["problemIds"])
    db.session.commit()
    return ok(contest_detail(contest), "更新成功")


@bp.delete("/<int:contest_id>")
def delete_contest(contest_id):
    admin_required()
    contest = db.session.get(Contest, contest_id)
    if contest is None:
        raise ApiError("比赛不存在", 1, 404)
    if db.session.query(db.exists().where(__import__("server.models", fromlist=["Submission"]).Submission.contest_id == contest_id)).scalar():
        raise ApiError("比赛已有提交记录，不能删除；请保留历史数据", 1, 409)
    ContestProblem.query.filter_by(contest_id=contest_id).delete()
    ContestParticipant.query.filter_by(contest_id=contest_id).delete()
    db.session.delete(contest)
    db.session.commit()
    return ok(None, "删除成功")


@bp.get("/<int:contest_id>/participants")
def list_participants(contest_id):
    admin_required()
    if db.session.get(Contest, contest_id) is None:
        raise ApiError("比赛不存在", 1, 404)
    rows = ContestParticipant.query.filter_by(contest_id=contest_id).all()
    users = [db.session.get(User, row.user_id) for row in rows]
    from ..serializers import user_dict
    return ok([user_dict(user) for user in users if user is not None])


@bp.post("/<int:contest_id>/participants")
def add_participants(contest_id):
    admin_required()
    if db.session.get(Contest, contest_id) is None:
        raise ApiError("比赛不存在", 1, 404)
    data = request.get_json(silent=True) or {}
    ids = data.get("userIds") or []
    if not isinstance(ids, list):
        raise ApiError("userIds 必须是数组")
    added = 0
    for raw_id in ids:
        try:
            user_id = int(raw_id)
        except (TypeError, ValueError):
            raise ApiError("用户 ID 无效")
        if db.session.get(User, user_id) is None:
            raise ApiError("用户不存在", 1, 404)
        if not ContestParticipant.query.filter_by(contest_id=contest_id, user_id=user_id).first():
            db.session.add(ContestParticipant(contest_id=contest_id, user_id=user_id))
            added += 1
    db.session.commit()
    return ok({"added": added}, "已添加参赛者")


@bp.delete("/<int:contest_id>/participants/<int:user_id>")
def remove_participant(contest_id, user_id):
    admin_required()
    if db.session.get(Contest, contest_id) is None:
        raise ApiError("比赛不存在", 1, 404)
    row = ContestParticipant.query.filter_by(contest_id=contest_id, user_id=user_id).first()
    if row:
        if Submission_for_participant_exists(contest_id, user_id):
            raise ApiError("该用户已有比赛提交，不能移除参赛资格", 1, 409)
        db.session.delete(row)
        db.session.commit()
    return ok(None, "已移除")


def Submission_for_participant_exists(contest_id, user_id):
    from ..models import Submission
    return Submission.query.filter_by(contest_id=contest_id, user_id=user_id).first() is not None


@bp.get("/<int:contest_id>/export.csv")
def export_csv(contest_id):
    admin_required()
    contest = db.session.get(Contest, contest_id)
    if contest is None:
        raise ApiError("比赛不存在", 1, 404)
    data = contest_rank(contest_id)
    output = io.StringIO()
    writer = csv.writer(output)
    header = ["排名", "用户名", "姓名", "学号", "班级", "总分", "通过题数"]
    for index, _ in enumerate(data["problems"]):
        letter = chr(65 + index) if index < 26 else "P" + str(index + 1)
        header += [letter + "得分", letter + "提交次数"]
    writer.writerow(header)
    for row in data["rows"]:
        user = db.session.get(User, row["userId"])
        line = [row["rank"], row["username"], user.real_name if user else "",
                user.student_no if user else "", user.class_name if user else "",
                row["totalScore"], row["solvedCount"]]
        for cell in row["cells"]:
            line += [cell["score"], cell["attempts"]]
        writer.writerow(line)
    filename = secure_filename(contest.title or ("contest-" + str(contest_id))) + ".csv"
    return Response("\ufeff" + output.getvalue(), mimetype="text/csv; charset=utf-8",
                    headers={"Content-Disposition": "attachment; filename*=UTF-8''" + quote(filename)})
