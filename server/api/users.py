import csv
import io

from flask import Blueprint, request
from werkzeug.security import generate_password_hash

from ..extensions import db
from ..models import User
from ..serializers import user_dict
from ..utils import ApiError, admin_required, ok, page_args, paginated

bp = Blueprint("users", __name__, url_prefix="/api/users")


@bp.get("")
def list_users():
    admin_required()
    page, size = page_args(10)
    query = User.query
    keyword = request.args.get("keyword", "").strip()
    if keyword:
        like = "%" + keyword + "%"
        query = query.filter(
            db.or_(User.username.like(like), User.nickname.like(like),
                   User.real_name.like(like), User.student_no.like(like))
        )
    if request.args.get("role"):
        query = query.filter_by(role=request.args["role"])
    return ok(paginated(query.order_by(User.id.asc()), page, size, user_dict))


@bp.post("")
def create_user():
    admin_required()
    data = request.get_json(silent=True) or {}
    username = str(data.get("username") or "").strip()
    password = str(data.get("password") or "123456")
    if not username:
        raise ApiError("用户名不能为空")
    if User.query.filter_by(username=username).first():
        raise ApiError("用户名已存在")
    user = User(
        username=username,
        password_hash=generate_password_hash(password),
        nickname=str(data.get("nickname") or username),
        real_name=str(data.get("realName") or ""),
        student_no=str(data.get("studentNo") or ""),
        class_name=str(data.get("className") or ""),
        email=str(data.get("email") or ""),
        role=str(data.get("role") or "student"),
    )
    db.session.add(user)
    db.session.commit()
    return ok(user_dict(user), "创建成功")


@bp.put("/<int:user_id>")
def update_user(user_id):
    admin_required()
    user = db.session.get(User, user_id)
    if user is None:
        raise ApiError("用户不存在", 1, 404)
    data = request.get_json(silent=True) or {}
    mapping = {
        "nickname": "nickname", "realName": "real_name", "studentNo": "student_no",
        "className": "class_name", "email": "email", "role": "role",
    }
    for key, attr in mapping.items():
        if key in data:
            setattr(user, attr, str(data[key] or ""))
    if data.get("password"):
        user.password_hash = generate_password_hash(str(data["password"]))
    db.session.commit()
    return ok(user_dict(user), "更新成功")


@bp.delete("/<int:user_id>")
def delete_user(user_id):
    admin_required()
    user = db.session.get(User, user_id)
    if user is None:
        raise ApiError("用户不存在", 1, 404)
    if user.username == "admin":
        raise ApiError("不能删除初始管理员")
    db.session.delete(user)
    db.session.commit()
    return ok(None, "删除成功")


@bp.post("/import")
def import_users():
    admin_required()
    uploaded = request.files.get("file")
    if uploaded is None:
        raise ApiError("请上传 CSV 文件")
    raw = uploaded.read()
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise ApiError("CSV 必须是 UTF-8 编码")
    reader = csv.DictReader(io.StringIO(text))
    created = 0
    skipped = 0
    for row in reader:
        username = (row.get("username") or row.get("用户名") or "").strip()
        if not username:
            continue
        if User.query.filter_by(username=username).first():
            skipped += 1
            continue
        user = User(
            username=username,
            password_hash=generate_password_hash((row.get("password") or "123456").strip()),
            nickname=(row.get("nickname") or row.get("姓名") or username).strip(),
            real_name=(row.get("real_name") or row.get("姓名") or "").strip(),
            student_no=(row.get("student_no") or row.get("学号") or "").strip(),
            class_name=(row.get("class_name") or row.get("班级") or "").strip(),
            email=(row.get("email") or "").strip(),
            role=(row.get("role") or "student").strip(),
        )
        db.session.add(user)
        created += 1
    db.session.commit()
    return ok({"created": created, "skipped": skipped}, "导入完成")
