"""公告。"""


from fastapi import APIRouter, Depends
from sqlalchemy import select

from ..db import get_db
from ..errors import ApiError, ok
from ..models import Announcement, User
from ..schemas import AnnouncementPayload
from ..security import admin_required
from ..serializers import announcement_dict

router = APIRouter(prefix="/api/announcements", tags=["announcements"])


@router.get("")
def list_announcements(db=Depends(get_db)):
    rows = (
        db.execute(
            select(Announcement).order_by(
                Announcement.pinned.desc(), Announcement.created_at.desc()
            )
        )
        .scalars()
        .all()
    )
    return ok([announcement_dict(item) for item in rows])


@router.post("")
def create_announcement(
    payload: AnnouncementPayload,
    _admin: User = Depends(admin_required),
    db=Depends(get_db),
):
    title = payload.title.strip()
    if not title:
        raise ApiError("公告标题不能为空")
    item = Announcement(
        title=title[:200], content=payload.content, pinned=bool(payload.pinned)
    )
    db.add(item)
    db.commit()
    return ok(announcement_dict(item), "创建成功")


@router.put("/{announcement_id}")
def update_announcement(
    announcement_id: int,
    payload: AnnouncementPayload,
    _admin: User = Depends(admin_required),
    db=Depends(get_db),
):
    item = db.get(Announcement, announcement_id)
    if item is None:
        raise ApiError("公告不存在", 404, 404)
    if payload.title.strip():
        item.title = payload.title.strip()[:200]
    item.content = payload.content
    item.pinned = bool(payload.pinned)
    db.commit()
    return ok(announcement_dict(item), "更新成功")


@router.delete("/{announcement_id}")
def delete_announcement(
    announcement_id: int,
    _admin: User = Depends(admin_required),
    db=Depends(get_db),
):
    item = db.get(Announcement, announcement_id)
    if item is None:
        raise ApiError("公告不存在", 404, 404)
    db.delete(item)
    db.commit()
    return ok(None, "删除成功")
