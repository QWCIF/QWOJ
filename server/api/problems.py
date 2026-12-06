from flask import Blueprint, request
from sqlalchemy import or_

from ..extensions import db
from ..models import Problem, Submission, User
from ..serializers import problem_detail, problem_dict
from ..utils import ApiError, admin_required, ok, page_args, paginated
from ..services.problem_repo import sync_problems

bp = Blueprint("problems", __name__, url_prefix="/api/problems")


def _query(keyword=None, difficulty=None):
    query = Problem.query
    if keyword:
        like = "%" + keyword + "%"
        query = query.filter(or_(Problem.title.like(like), Problem.task_key.like(like)))
    if difficulty:
        query = query.filter_by(difficulty=difficulty)
    return query.order_by(Problem.id.asc())


@bp.get("")
def list_problems():
    page, size = page_args(20)
    keyword = request.args.get("keyword", "").strip()
    difficulty = request.args.get("difficulty", "").strip()
    return ok(paginated(_query(keyword, difficulty), page, size, problem_dict))


@bp.get("/<int:problem_id>")
def get_problem(problem_id):
    problem = db.session.get(Problem, problem_id)
    if problem is None:
        raise ApiError("题目不存在", 1, 404)
    return ok(problem_detail(problem))


@bp.post("/sync")
def sync():
    admin_required()
    result = sync_problems()
    return ok(result, "题库同步完成")


@bp.post("")
def create_problem():
    admin_required()
    data = request.get_json(silent=True) or {}
    task_key = str(data.get("taskKey") or "").strip()
    if not task_key:
        raise ApiError("taskKey 不能为空")
    if Problem.query.filter_by(task_key=task_key).first():
        raise ApiError("题目已存在")
    from ..services.problem_repo import _stable_id
    problem = Problem(id=_stable_id(task_key), task_key=task_key)
    problem.title = str(data.get("title") or task_key)
    db.session.add(problem)
    db.session.commit()
    return ok(problem_detail(problem), "创建成功")


@bp.put("/<int:problem_id>")
def update_problem(problem_id):
    admin_required()
    problem = db.session.get(Problem, problem_id)
    if problem is None:
        raise ApiError("题目不存在", 1, 404)
    data = request.get_json(silent=True) or {}
    for field, attr in (("title", "title"), ("difficulty", "difficulty"), ("description", "description")):
        if field in data:
            setattr(problem, attr, str(data[field]))
    if "timeLimit" in data:
        problem.time_limit = int(data["timeLimit"])
    if "memoryLimit" in data:
        problem.memory_limit = int(data["memoryLimit"])
    if "tags" in data:
        problem.set_json("tags_json", data["tags"] or [])
    db.session.commit()
    return ok(problem_detail(problem), "更新成功")


@bp.delete("/<int:problem_id>")
def delete_problem(problem_id):
    admin_required()
    problem = db.session.get(Problem, problem_id)
    if problem is None:
        raise ApiError("题目不存在", 1, 404)
    db.session.delete(problem)
    db.session.commit()
    return ok(None, "删除成功")
