from flask import Blueprint, request

from ..extensions import db
from ..models import Announcement
from ..serializers import announcement_dict
from ..utils import ApiError, admin_required, ok

bp = Blueprint("announcements", __name__, url_prefix="/api/announcements")


@bp.get("")
def list_announcements():
    rows = Announcement.query.order_by(
        Announcement.pinned.desc(), Announcement.created_at.desc()
    ).all()
    return ok([announcement_dict(a) for a in rows])


@bp.post("")
def create_announcement():
    admin_required()
    data = request.get_json(silent=True) or {}
    item = Announcement(
        title=str(data.get("title") or "未命名公告"),
        content=str(data.get("content") or ""),
        pinned=bool(data.get("pinned")),
    )
    db.session.add(item)
    db.session.commit()
    return ok(announcement_dict(item), "创建成功")


@bp.put("/<int:announcement_id>")
def update_announcement(announcement_id):
    admin_required()
    item = db.session.get(Announcement, announcement_id)
    if item is None:
        raise ApiError("公告不存在", 1, 404)
    data = request.get_json(silent=True) or {}
    if "title" in data:
        item.title = str(data["title"])
    if "content" in data:
        item.content = str(data["content"])
    if "pinned" in data:
        item.pinned = bool(data["pinned"])
    db.session.commit()
    return ok(announcement_dict(item), "更新成功")


@bp.delete("/<int:announcement_id>")
def delete_announcement(announcement_id):
    admin_required()
    item = db.session.get(Announcement, announcement_id)
    if item is None:
        raise ApiError("公告不存在", 1, 404)
    db.session.delete(item)
    db.session.commit()
    return ok(None, "删除成功")
