from flask import Blueprint, request
from flask_jwt_extended import create_access_token
from werkzeug.security import check_password_hash, generate_password_hash

from ..extensions import db
from ..models import User
from ..serializers import user_dict
from ..utils import ApiError, current_user, ok

bp = Blueprint("auth", __name__, url_prefix="/api/auth")


@bp.post("/login")
def login():
    data = request.get_json(silent=True) or {}
    username = str(data.get("username") or "").strip()
    password = str(data.get("password") or "")
    user = User.query.filter_by(username=username).first()
    if user is None or not check_password_hash(user.password_hash, password):
        raise ApiError("用户名或密码错误", 1, 401)
    token = create_access_token(identity=str(user.id), additional_claims={"role": user.role})
    return ok({"token": token, "user": user_dict(user)}, "登录成功")


@bp.post("/register")
def register():
    data = request.get_json(silent=True) or {}
    username = str(data.get("username") or "").strip()
    password = str(data.get("password") or "")
    nickname = str(data.get("nickname") or username).strip()
    if not (3 <= len(username) <= 32):
        raise ApiError("用户名长度需为 3-32 个字符")
    if len(password) < 6:
        raise ApiError("密码至少 6 位")
    if User.query.filter_by(username=username).first():
        raise ApiError("用户名已存在")
    user = User(
        username=username,
        password_hash=generate_password_hash(password),
        nickname=nickname,
        role="student",
    )
    db.session.add(user)
    db.session.commit()
    token = create_access_token(identity=str(user.id), additional_claims={"role": user.role})
    return ok({"token": token, "user": user_dict(user)}, "注册成功")


@bp.get("/me")
def me():
    return ok(user_dict(current_user()))
