"""提交记录、评测状态轮询与结果文件。"""


import json

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import or_

from ..db import get_db
from ..errors import ApiError, ok
from ..models import Submission, User
from ..security import admin_required, current_user
from ..serializers import submission_dict

router = APIRouter(prefix="/api", tags=["submissions"])

TERMINAL = {
    "accepted",
    "wrong_answer",
    "time_limit_exceeded",
    "memory_limit_exceeded",
    "runtime_error",
    "compile_error",
    "system_error",
}


def _can_view(submission: Submission, user: User) -> bool:
    return user.role == "admin" or submission.user_id == user.id


def _load_visible(db, submission_id: int, user: User) -> Submission:
    submission = db.get(Submission, submission_id)
    if submission is None:
        raise ApiError("提交记录不存在", 404, 404)
    if not _can_view(submission, user):
        raise ApiError("没有权限查看该提交", 403, 403)
    return submission


@router.get("/submissions")
def list_submissions(
    db=Depends(get_db),
    user: User = Depends(current_user),
    page: int = Query(1),
    pageSize: int = Query(10),
    problemId: int | None = Query(None),
    username: str = Query(""),
    status: str = Query(""),
):
    page = max(1, page)
    size = max(1, min(pageSize, 100))
    query = db.query(Submission)
    if user.role != "admin":
        query = query.filter(Submission.user_id == user.id)
    if problemId:
        query = query.filter(Submission.problem_id == problemId)
    if status:
        query = query.filter(Submission.status == status)
    if username:
        query = query.join(User, User.id == Submission.user_id).filter(
            or_(User.username.like(f"%{username}%"), User.nickname.like(f"%{username}%"))
        )
    total = query.count()
    rows = (
        query.order_by(Submission.id.desc())
        .offset((page - 1) * size)
        .limit(size)
        .all()
    )
    return ok(
        {
            "items": [submission_dict(db, row) for row in rows],
            "total": total,
            "page": page,
            "pageSize": size,
        }
    )


@router.get("/submissions/{submission_id}")
def get_submission(
    submission_id: int,
    db=Depends(get_db),
    user: User = Depends(current_user),
):
    submission = _load_visible(db, submission_id, user)
    data = submission_dict(db, submission)
    data["compileMsg"] = submission.compile_msg or ""
    data["errorMessage"] = submission.error_message or ""
    return ok(data)


@router.delete("/submissions/{submission_id}")
def delete_submission(
    submission_id: int,
    _admin: User = Depends(admin_required),
    db=Depends(get_db),
):
    submission = db.get(Submission, submission_id)
    if submission is None:
        raise ApiError("提交记录不存在", 404, 404)
    db.delete(submission)
    db.commit()
    return ok(None, "删除成功")


def _status_payload(submission: Submission) -> dict:
    if submission.status in TERMINAL:
        progress = 100
    elif submission.status == "judging":
        progress = 50
    else:
        progress = 5
    return {
        "submissionId": submission.id,
        "status": submission.status,
        "progress": progress,
    }


@router.get("/submissions/{submission_id}/status")
@router.get("/judge/submissions/{submission_id}/status")
def submission_status(
    submission_id: int,
    db=Depends(get_db),
    user: User = Depends(current_user),
):
    submission = _load_visible(db, submission_id, user)
    return ok(_status_payload(submission))


def _result_response(submission: Submission) -> Response:
    if submission.result_json:
        return Response(content=submission.result_json, media_type="application/json")
    if submission.status in TERMINAL:
        # 兜底：终态但没有结果文件时也返回可展示的 IE 结果
        message = submission.error_message or "评测结果缺失"
        payload = {
            "verdict": "IE",
            "score": 0,
            "total_score": 0,
            "tests": [],
            "subtasks": [],
            "compile_msg": message,
            "message": message,
        }
        return Response(content=json.dumps(payload, ensure_ascii=False), media_type="application/json")
    raise ApiError("评测结果尚未生成", 404, 404)


@router.get("/submissions/{submission_id}/result-file")
@router.get("/judge/submissions/{submission_id}/result")
def submission_result(
    submission_id: int,
    db=Depends(get_db),
    user: User = Depends(current_user),
):
    submission = _load_visible(db, submission_id, user)
    return _result_response(submission)
