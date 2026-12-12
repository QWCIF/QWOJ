"""认证：登录 / 注册 / 当前用户。"""


import re

from fastapi import APIRouter, Depends, Request
from sqlalchemy import select

from ..db import get_db
from ..errors import ApiError, ok
from ..models import User
from ..schemas import LoginPayload, RegisterPayload
from ..security import create_access_token, current_user, hash_password, verify_password
from ..serializers import user_dict

router = APIRouter(prefix="/api/auth", tags=["auth"])

USERNAME_RE = re.compile(r"^[A-Za-z0-9_-]{3,32}$")


@router.post("/login")
def login(payload: LoginPayload, request: Request, db=Depends(get_db)):
    user = db.execute(
        select(User).where(User.username == payload.username)
    ).scalar_one_or_none()
    if user is None or not verify_password(payload.password, user.password_hash):
        raise ApiError("用户名或密码错误", 401, 401)
    token = create_access_token(request.app.state.settings, user)
    return ok({"token": token, "user": user_dict(user)}, "登录成功")


@router.post("/register")
def register(payload: RegisterPayload, request: Request, db=Depends(get_db)):
    settings = request.app.state.settings
    if not settings.allow_registration:
        raise ApiError("本站未开放注册，请联系管理员", 403, 403)
    username = payload.username.strip()
    if not USERNAME_RE.match(username):
        raise ApiError("用户名需为 3-32 位字母、数字、下划线或连字符")
    password = payload.password
    if len(password) < 6:
        raise ApiError("密码至少 6 位")
    exists = db.execute(select(User.id).where(User.username == username)).first()
    if exists:
        raise ApiError("用户名已存在", 409, 409)

    nickname = payload.nickname.strip() or username
    user = User(
        username=username,
        password_hash=hash_password(password),
        nickname=nickname,
        email=payload.email.strip(),
        role="student",
    )
    db.add(user)
    db.commit()
    token = create_access_token(settings, user)
    return ok({"token": token, "user": user_dict(user)}, "注册成功")


@router.get("/me")
def me(user: User = Depends(current_user)):
    return ok(user_dict(user))
