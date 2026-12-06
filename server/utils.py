
from flask import jsonify, request
from flask_jwt_extended import get_jwt_identity, verify_jwt_in_request

from .extensions import db
from .timeutil import iso, utcnow


class ApiError(Exception):
    def __init__(self, message, code=1, status=400):
        super().__init__(message)
        self.message = message
        self.code = code
        self.status = status


def ok(data=None, message="ok"):
    return jsonify({"code": 0, "message": message, "data": data})


def fail(message, code=1, status=400):
    return jsonify({"code": code, "message": message, "data": None}), status


def page_args(default_size=10, max_size=100):
    try:
        page = max(1, int(request.args.get("page", 1)))
    except (TypeError, ValueError):
        page = 1
    try:
        size = int(request.args.get("pageSize", default_size))
    except (TypeError, ValueError):
        size = default_size
    return page, max(1, min(size, max_size))


def paginated(query, page, size, mapper):
    total = query.count()
    items = query.offset((page - 1) * size).limit(size).all()
    return {"items": [mapper(x) for x in items], "total": total, "page": page, "pageSize": size}


def current_user():
    verify_jwt_in_request()
    from .models import User
    uid = get_jwt_identity()
    user = db.session.get(User, int(uid))
    if user is None:
        raise ApiError("登录状态已失效", 401, 401)
    return user


def admin_required():
    user = current_user()
    if user.role != "admin":
        raise ApiError("没有权限执行该操作", 403, 403)
    return user
