from flask import current_app
from werkzeug.security import generate_password_hash

from .extensions import db
from .models import Announcement, User


def ensure_seed():
    cfg = current_app.config
    username = cfg.get("ADMIN_USERNAME", "admin")
    if User.query.filter_by(username=username).first() is None:
        db.session.add(User(
            username=username,
            password_hash=generate_password_hash(cfg.get("ADMIN_PASSWORD", "admin123")),
            nickname="系统管理员",
            role="admin",
        ))
    if Announcement.query.count() == 0:
        db.session.add(Announcement(
            title="欢迎使用 QWOJ",
            content="QWOJ 已接入 QWOI 评测机，提交后会自动排队评测。",
            pinned=True,
        ))
    db.session.commit()
