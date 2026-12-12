"""口令哈希、JWT 与鉴权依赖。"""


import base64
import hashlib
import hmac
import secrets
from datetime import UTC, datetime, timedelta

import jwt
from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from .db import get_db
from .errors import ApiError
from .models import User

PBKDF2_ITERATIONS = 260_000
_ALGORITHM = "HS256"
_bearer = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS)
    return "pbkdf2_sha256${}${}${}".format(
        PBKDF2_ITERATIONS,
        base64.b64encode(salt).decode("ascii"),
        base64.b64encode(digest).decode("ascii"),
    )


def verify_password(password: str, stored: str) -> bool:
    try:
        scheme, iterations, salt_b64, digest_b64 = stored.split("$", 3)
        if scheme != "pbkdf2_sha256":
            return False
        salt = base64.b64decode(salt_b64)
        expected = base64.b64decode(digest_b64)
        actual = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), salt, int(iterations)
        )
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def create_access_token(settings, user: User) -> str:
    now = datetime.now(UTC)
    claims = {
        "sub": str(user.id),
        "username": user.username,
        "role": user.role,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=settings.token_hours)).timestamp()),
    }
    return jwt.encode(claims, settings.secret_key, algorithm=_ALGORITHM)


def decode_token(settings, token: str) -> dict:
    try:
        return jwt.decode(token, settings.secret_key, algorithms=[_ALGORITHM])
    except jwt.ExpiredSignatureError as exc:
        raise ApiError("登录已过期，请重新登录", 401, 401) from exc
    except jwt.InvalidTokenError as exc:
        raise ApiError("登录凭证无效", 401, 401) from exc


def _user_from_credentials(request: Request, credentials: HTTPAuthorizationCredentials | None) -> User | None:
    if credentials is None or not credentials.credentials:
        return None
    claims = decode_token(request.app.state.settings, credentials.credentials)
    try:
        user_id = int(claims.get("sub"))
    except (TypeError, ValueError) as exc:
        raise ApiError("登录凭证无效", 401, 401) from exc
    session = request.app.state.db.session()
    try:
        user = session.get(User, user_id)
        if user is None:
            raise ApiError("登录状态已失效", 401, 401)
        # expire_on_commit=False + 会话关闭前把字段读进内存
        session.expunge(user)
        return user
    finally:
        session.close()


def current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    _db=Depends(get_db),
) -> User:
    user = _user_from_credentials(request, credentials)
    if user is None:
        raise ApiError("请先登录", 401, 401)
    return user


def optional_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    _db=Depends(get_db),
) -> User | None:
    return _user_from_credentials(request, credentials)


def admin_required(user: User = Depends(current_user)) -> User:
    if user.role != "admin":
        raise ApiError("没有权限执行该操作", 403, 403)
    return user
