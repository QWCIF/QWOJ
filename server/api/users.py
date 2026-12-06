import csv
import io

from flask import Blueprint, request
from werkzeug.security import generate_password_hash

from ..extensions import db
from ..models import ContestParticipant, Submission, User
from ..serializers import user_dict
from ..utils import ApiError, admin_required, ok, page_args, paginated

bp = Blueprint("users", __name__, url_prefix="/api/users")
VALID_ROLES = {"student", "admin", "guest"}


def _validate_username(value):
    value = str(value or "").strip()
    if not (3 <= len(value) <= 32) or not all(char.isalnum() or char in "_-" for char in value):
        raise ApiError("用户名需为 3-32 位字母、数字、下划线或连字符")
    return value


def _validate_role(value):
    role = str(value or "student").strip()
    if role not in VALID_ROLES:
        raise ApiError("用户角色无效")
    return role


@bp.get("")
def list_users():
    admin_required()
    page, size = page_args(10)
    query = User.query
    keyword = request.args.get("keyword", "").strip()
    if keyword:
        like = "%" + keyword + "%"
        query = query.filter(db.or_(User.username.like(like), User.nickname.like(like), User.real_name.like(like), User.student_no.like(like)))
    if request.args.get("role"):
        role = request.args["role"]
        if role not in VALID_ROLES:
            raise ApiError("用户角色无效")
        query = query.filter_by(role=role)
    return ok(paginated(query.order_by(User.id.asc()), page, size, user_dict))


@bp.post("")
def create_user():
    admin_required()
    data = request.get_json(silent=True) or {}
    username = _validate_username(data.get("username"))
    password = str(data.get("password") or "123456")
    if len(password) < 6:
        raise ApiError("密码至少 6 位")
    if User.query.filter_by(username=username).first():
        raise ApiError("用户名已存在")
    user = User(username=username, password_hash=generate_password_hash(password),
                nickname=str(data.get("nickname") or username).strip(),
                real_name=str(data.get("realName") or "").strip(),
                student_no=str(data.get("studentNo") or "").strip(),
                class_name=str(data.get("className") or "").strip(),
                email=str(data.get("email") or "").strip(), role=_validate_role(data.get("role")))
    db.session.add(user)
    db.session.commit()
    return ok(user_dict(user), "创建成功")


@bp.put("/<int:user_id>")
def update_user(user_id):
    actor = admin_required()
    user = db.session.get(User, user_id)
    if user is None:
        raise ApiError("用户不存在", 1, 404)
    data = request.get_json(silent=True) or {}
    mapping = {"nickname": "nickname", "realName": "real_name", "studentNo": "student_no", "className": "class_name", "email": "email"}
    for key, attr in mapping.items():
        if key in data:
            setattr(user, attr, str(data[key] or "").strip())
    if "role" in data:
        role = _validate_role(data["role"])
        if user.role == "admin" and role != "admin" and User.query.filter_by(role="admin").count() <= 1:
            raise ApiError("不能移除最后一个管理员")
        user.role = role
    if data.get("password"):
        password = str(data["password"])
        if len(password) < 6:
            raise ApiError("密码至少 6 位")
        user.password_hash = generate_password_hash(password)
    if actor.id == user.id and user.role != "admin":
        raise ApiError("不能移除自己的管理员权限")
    db.session.commit()
    return ok(user_dict(user), "更新成功")


@bp.delete("/<int:user_id>")
def delete_user(user_id):
    actor = admin_required()
    user = db.session.get(User, user_id)
    if user is None:
        raise ApiError("用户不存在", 1, 404)
    if actor.id == user.id:
        raise ApiError("不能删除当前登录的管理员")
    if user.role == "admin" and User.query.filter_by(role="admin").count() <= 1:
        raise ApiError("不能删除最后一个管理员")
    if Submission.query.filter_by(user_id=user_id).first() or ContestParticipant.query.filter_by(user_id=user_id).first():
        raise ApiError("用户已有提交或参赛历史，不能删除；请停用/改为 guest 以保留历史", 1, 409)
    db.session.delete(user)
    db.session.commit()
    return ok(None, "删除成功")


@bp.post("/import")
def import_users():
    admin_required()
    uploaded = request.files.get("file")
    if uploaded is None:
        raise ApiError("请上传 CSV 文件")
    raw = uploaded.read(2 * 1024 * 1024 + 1)
    if len(raw) > 2 * 1024 * 1024:
        raise ApiError("CSV 文件超过 2 MB 限制")
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise ApiError("CSV 必须是 UTF-8 编码")
    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames:
        raise ApiError("CSV 缺少表头")
    created = skipped = 0
    seen = set()
    try:
        for row in reader:
            username_raw = row.get("username") or row.get("用户名") or ""
            if not username_raw.strip():
                continue
            username = _validate_username(username_raw)
            if username in seen or User.query.filter_by(username=username).first():
                skipped += 1
                seen.add(username)
                continue
            seen.add(username)
            password = (row.get("password") or "123456").strip()
            if len(password) < 6:
                raise ApiError("CSV 中所有密码必须至少 6 位")
            user = User(username=username, password_hash=generate_password_hash(password),
                        nickname=(row.get("nickname") or row.get("姓名") or username).strip(),
                        real_name=(row.get("real_name") or row.get("姓名") or "").strip(),
                        student_no=(row.get("student_no") or row.get("学号") or "").strip(),
                        class_name=(row.get("class_name") or row.get("班级") or "").strip(),
                        email=(row.get("email") or "").strip(), role=_validate_role(row.get("role")))
            db.session.add(user)
            created += 1
        db.session.commit()
    except Exception:
        db.session.rollback()
        raise
    return ok({"created": created, "skipped": skipped}, "导入完成")
