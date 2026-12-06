from flask import Blueprint, request
from sqlalchemy import or_

from ..extensions import db
from ..models import Problem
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
    try:
        result = sync_problems()
    except Exception:
        db.session.rollback()
        raise
    return ok(result, "题库同步完成")


# qwoi-problems is the authoritative source. Keep compatibility routes so older
# admin clients receive an explicit explanation rather than mutating local copies.
@bp.post("")
def create_problem():
    admin_required()
    raise ApiError("题目只能在 QWCIF/qwoi-problems 中维护；同步后由 QWOJ 展示", 1, 409)


@bp.put("/<int:problem_id>")
def update_problem(problem_id):
    admin_required()
    if db.session.get(Problem, problem_id) is None:
        raise ApiError("题目不存在", 1, 404)
    raise ApiError("题目只能在 QWCIF/qwoi-problems 中修改；请先修改题库再同步", 1, 409)


@bp.delete("/<int:problem_id>")
def delete_problem(problem_id):
    admin_required()
    if db.session.get(Problem, problem_id) is None:
        raise ApiError("题目不存在", 1, 404)
    raise ApiError("QWOJ 不删除题库中的题目；请在权威题库维护并重新同步", 1, 409)
