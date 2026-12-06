import csv
import io
from datetime import datetime, timezone

from flask import Blueprint, Response, request
from werkzeug.utils import secure_filename

from ..extensions import db
from ..models import Contest, ContestParticipant, ContestProblem, Problem, User
from ..serializers import contest_detail, contest_dict
from ..services.scoring import contest_rank
from ..utils import ApiError, admin_required, current_user, ok, page_args, paginated, utcnow

bp = Blueprint("contests", __name__, url_prefix="/api/contests")


def _parse_dt(value):
    if value in (None, ""):
        return None
    text = str(value).strip().replace("Z", "+00:00")
    try:
        dt = datetime.fromisoformat(text)
    except ValueError:
        raise ApiError("时间格式无效")
    if dt.tzinfo is not None:
        dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def _apply(contest, data):
    contest.title = str(data.get("title") or contest.title or "未命名比赛")
    contest.description = str(data.get("description") or "")
    if data.get("startTime"):
        contest.start_time = _parse_dt(data["startTime"])
    if data.get("endTime"):
        contest.end_time = _parse_dt(data["endTime"])
    contest.format = str(data.get("format") or "ioi")
    contest.set_json("languages_json", data.get("languages") or [])
    contest.freeze_at = _parse_dt(data.get("freezeAt")) if data.get("freezeAt") else None
    if contest.start_time and contest.end_time and contest.end_time <= contest.start_time:
        raise ApiError("结束时间必须晚于开始时间")


def _set_problems(contest_id, problem_ids):
    ContestProblem.query.filter_by(contest_id=contest_id).delete()
    for index, pid in enumerate(problem_ids or []):
        try:
            pid = int(pid)
        except (TypeError, ValueError):
            continue
        if db.session.get(Problem, pid) is None:
            continue
        db.session.add(ContestProblem(contest_id=contest_id, problem_id=pid, ordinal=index))


@bp.get("")
def list_contests():
    page, size = page_args(10)
    status = request.args.get("status", "").strip()
    query = Contest.query.order_by(Contest.start_time.desc())
    items = query.all()
    if status:
        items = [c for c in items if c.status == status]
    total = len(items)
    start = (page - 1) * size
    return ok({
        "items": [contest_dict(c) for c in items[start:start + size]],
        "total": total,
        "page": page,
        "pageSize": size,
    })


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
    contest = Contest(
        title="未命名比赛",
        start_time=utcnow(),
        end_time=utcnow(),
    )
    _apply(contest, data)
    db.session.add(contest)
    db.session.commit()
    _set_problems(contest.id, data.get("problemIds"))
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
        _set_problems(contest.id, data.get("problemIds"))
    db.session.commit()
    return ok(contest_detail(contest), "更新成功")


@bp.delete("/<int:contest_id>")
def delete_contest(contest_id):
    admin_required()
    contest = db.session.get(Contest, contest_id)
    if contest is None:
        raise ApiError("比赛不存在", 1, 404)
    ContestProblem.query.filter_by(contest_id=contest_id).delete()
    ContestParticipant.query.filter_by(contest_id=contest_id).delete()
    db.session.delete(contest)
    db.session.commit()
    return ok(None, "删除成功")


@bp.get("/<int:contest_id>/participants")
def list_participants(contest_id):
    admin_required()
    rows = ContestParticipant.query.filter_by(contest_id=contest_id).all()
    users = [db.session.get(User, row.user_id) for row in rows]
    from ..serializers import user_dict
    return ok([user_dict(u) for u in users if u is not None])


@bp.post("/<int:contest_id>/participants")
def add_participants(contest_id):
    admin_required()
    data = request.get_json(silent=True) or {}
    ids = data.get("userIds") or []
    added = 0
    for uid in ids:
        try:
            uid = int(uid)
        except (TypeError, ValueError):
            continue
        if db.session.get(User, uid) is None:
            continue
        if ContestParticipant.query.filter_by(contest_id=contest_id, user_id=uid).first():
            continue
        db.session.add(ContestParticipant(contest_id=contest_id, user_id=uid))
        added += 1
    db.session.commit()
    return ok({"added": added}, "已添加参赛者")


@bp.delete("/<int:contest_id>/participants/<int:user_id>")
def remove_participant(contest_id, user_id):
    admin_required()
    row = ContestParticipant.query.filter_by(contest_id=contest_id, user_id=user_id).first()
    if row:
        db.session.delete(row)
        db.session.commit()
    return ok(None, "已移除")


@bp.get("/<int:contest_id>/export.csv")
def export_csv(contest_id):
    admin_required()
    contest = db.session.get(Contest, contest_id)
    if contest is None:
        raise ApiError("比赛不存在", 1, 404)
    data = contest_rank(contest_id)
    problems = data["problems"]
    output = io.StringIO()
    writer = csv.writer(output)
    header = ["排名", "用户名", "姓名", "学号", "班级", "总分", "通过题数"]
    for index, problem in enumerate(problems):
        letter = chr(65 + index) if index < 26 else "P" + str(index + 1)
        header += [letter + "得分", letter + "提交次数"]
    writer.writerow(header)
    for row in data["rows"]:
        user = User.query.filter_by(id=row["userId"]).first()
        line = [row["rank"], row["username"], user.real_name if user else "", user.student_no if user else "",
                user.class_name if user else "", row["totalScore"], row["solvedCount"]]
        for cell in row["cells"]:
            line += [cell["score"], cell["attempts"]]
        writer.writerow(line)
    body = "\ufeff" + output.getvalue()
    filename = secure_filename(contest.title or ("contest-" + str(contest_id))) + ".csv"
    return Response(body, mimetype="text/csv; charset=utf-8",
                    headers={"Content-Disposition": "attachment; filename*=UTF-8''" +
                             __import__("urllib.parse").parse.quote(filename)})
