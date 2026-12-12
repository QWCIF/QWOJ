"""题目：列表 / 详情 / 题库同步。

题目以 QWCIF/qwoi-problems 为唯一权威，QWOJ 不提供改题接口。
"""


import json

from fastapi import APIRouter, Depends, Query, Request

from ..db import get_db
from ..errors import ApiError, ok
from ..models import Problem, SyncState, User, iso
from ..security import admin_required, optional_user
from ..serializers import problem_detail, problem_dict, problem_stats
from ..services.github import GitHubClient, GitHubError
from ..services.problems_sync import sync_problems

router = APIRouter(prefix="/api", tags=["problems"])


def _page_args(page: int, pageSize: int) -> tuple[int, int]:
    page = max(1, page)
    page_size = max(1, min(pageSize, 100))
    return page, page_size


def _list_problems(db, user, page: int, page_size: int, keyword: str, difficulty: str):
    query = db.query(Problem)
    if keyword:
        like = f"%{keyword.strip()}%"
        query = query.filter(
            (Problem.title.like(like)) | (Problem.task_key.like(like))
        )
    if difficulty:
        query = query.filter(Problem.difficulty == difficulty)
    total = query.count()
    items = (
        query.order_by(Problem.id.asc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    stats = problem_stats(db, [item.id for item in items], user.id if user else None)
    return {
        "items": [problem_dict(item, stats[item.id]) for item in items],
        "total": total,
        "page": page,
        "pageSize": page_size,
    }


@router.get("/problems")
@router.get("/problem-source/problems")
def list_problems(
    request: Request,
    db=Depends(get_db),
    user: User | None = Depends(optional_user),
    page: int = Query(1),
    pageSize: int = Query(20),
    keyword: str = Query(""),
    difficulty: str = Query(""),
):
    page, page_size = _page_args(page, pageSize)
    return ok(_list_problems(db, user, page, page_size, keyword, difficulty))


def _get_problem(db, user, problem_id: int):
    problem = db.get(Problem, problem_id)
    if problem is None:
        raise ApiError("题目不存在", 404, 404)
    stats = problem_stats(db, [problem.id], user.id if user else None)
    return problem_detail(problem, stats[problem.id])


@router.get("/problems/sync-state")
def sync_state(_admin: User = Depends(admin_required), db=Depends(get_db)):
    state = db.get(SyncState, 1)
    if state is None:
        return ok({"source": "", "syncedAt": None, "stats": {}})
    try:
        stats = json.loads(state.stats_json or "{}")
    except ValueError:
        stats = {}
    return ok(
        {"source": state.source or "", "syncedAt": iso(state.synced_at), "stats": stats}
    )


@router.get("/problems/{problem_id}")
@router.get("/problem-source/problems/{problem_id}")
def get_problem(
    problem_id: int,
    db=Depends(get_db),
    user: User | None = Depends(optional_user),
):
    return ok(_get_problem(db, user, problem_id))


@router.post("/problems/sync")
def sync(
    request: Request,
    _admin: User = Depends(admin_required),
    db=Depends(get_db),
):
    settings = request.app.state.settings
    client = (
        GitHubClient(settings.github_token, settings.github_api)
        if settings.github_token
        else None
    )
    try:
        result = sync_problems(db, settings, client=client)
    except GitHubError as exc:
        db.rollback()
        raise ApiError(f"读取题库仓库失败: {exc.message}", 502, 502) from exc
    except ValueError as exc:
        db.rollback()
        raise ApiError(str(exc), 400) from exc
    return ok(result, "题库同步完成")


def _reject_edit():
    raise ApiError(
        "题目以 QWCIF/qwoi-problems 为准，请修改题库后重新同步",
        409,
        409,
    )


@router.post("/problems")
def create_problem(_admin: User = Depends(admin_required)):
    _reject_edit()


@router.put("/problems/{problem_id}")
def update_problem(problem_id: int, _admin: User = Depends(admin_required)):
    _reject_edit()


@router.delete("/problems/{problem_id}")
def delete_problem(problem_id: int, _admin: User = Depends(admin_required)):
    _reject_edit()
