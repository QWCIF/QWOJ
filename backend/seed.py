"""首次启动初始化：管理员账号 + 欢迎公告。"""


from sqlalchemy import select

from .models import Announcement, User
from .security import hash_password


def ensure_seed(session, settings) -> None:
    admin = session.execute(
        select(User).where(User.username == settings.admin_username)
    ).scalar_one_or_none()
    if admin is None:
        admin = User(
            username=settings.admin_username,
            password_hash=hash_password(settings.admin_password),
            nickname="系统管理员",
            role="admin",
        )
        session.add(admin)
        session.commit()

    if session.execute(select(Announcement.id).limit(1)).first() is None:
        session.add(
            Announcement(
                title="欢迎使用 QWOJ",
                content="提交后会自动排队，由 QWOI 评测机返回结果。比赛与题目以题库仓库为准。",
                pinned=True,
            )
        )
        session.commit()
