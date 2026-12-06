from flask import Blueprint, request
from sqlalchemy import or_

from ..extensions import db
from ..models import Problem
from ..serializers import problem_detail, problem_dict
from ..utils import ApiError, ok, page_args, paginated

bp = Blueprint("problem_source", __name__, url_prefix="/api/problem-source")


@bp.get("/problems")
def list_source_problems():
    page, size = page_args(20)
    keyword = request.args.get("keyword", "").strip()
    query = Problem.query
    if keyword:
        like = "%" + keyword + "%"
        query = query.filter(or_(Problem.title.like(like), Problem.task_key.like(like)))
    return ok(paginated(query.order_by(Problem.id.asc()), page, size, problem_dict))


@bp.get("/problems/<int:problem_id>")
def get_source_problem(problem_id):
    problem = db.session.get(Problem, problem_id)
    if problem is None:
        raise ApiError("题目不存在", 1, 404)
    return ok(problem_detail(problem))
