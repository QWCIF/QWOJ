from flask import Blueprint, request

from ..extensions import db
from ..models import Problem, Submission, User
from ..serializers import submission_dict
from ..utils import ApiError, admin_required, current_user, ok, page_args, paginated

bp = Blueprint("submissions", __name__, url_prefix="/api/submissions")


@bp.get("")
def list_submissions():
    user = current_user()
    page, size = page_args(10)
    query = Submission.query
    if user.role != "admin":
        query = query.filter_by(user_id=user.id)
    if request.args.get("problemId"):
        try:
            query = query.filter_by(problem_id=int(request.args["problemId"]))
        except ValueError:
            pass
    if request.args.get("status"):
        query = query.filter_by(status=request.args["status"])
    if request.args.get("username"):
        like = "%" + request.args["username"] + "%"
        query = query.join(User, User.id == Submission.user_id).filter(User.username.like(like))
    query = query.order_by(Submission.id.desc())
    return ok(paginated(query, page, size, submission_dict))


@bp.get("/<int:submission_id>")
def get_submission(submission_id):
    user = current_user()
    sub = db.session.get(Submission, submission_id)
    if sub is None:
        raise ApiError("提交记录不存在", 1, 404)
    if user.role != "admin" and sub.user_id != user.id:
        raise ApiError("没有权限查看该提交", 403, 403)
    return ok(submission_dict(sub))


@bp.delete("/<int:submission_id>")
def delete_submission(submission_id):
    admin_required()
    sub = db.session.get(Submission, submission_id)
    if sub is None:
        raise ApiError("提交记录不存在", 1, 404)
    db.session.delete(sub)
    db.session.commit()
    return ok(None, "删除成功")
