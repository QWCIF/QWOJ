"""用户管理：CRUD + CSV 批量导入。"""


import csv
import io

from fastapi import APIRouter, Depends, File, Query, UploadFile
from sqlalchemy import or_, select

from ..db import get_db
from ..errors import ApiError, ok
from ..models import ContestParticipant, Submission, User
from ..schemas import UserCreatePayload, UserUpdatePayload
from ..security import admin_required, hash_password
from ..serializers import user_dict

router = APIRouter(prefix="/api/users", tags=["users"])

VALID_ROLES = {"student", "admin", "guest"}
_USERNAME_CHARS = set("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-")


def _username(value: str) -> str:
    value = str(value or "").strip()
    if not (3 <= len(value) <= 32) or any(char not in _USERNAME_CHARS for char in value):
        raise ApiError("用户名需为 3-32 位字母、数字、下划线或连字符")
    return value


def _role(value: str | None) -> str:
    role = str(value or "student").strip()
    if role not in VALID_ROLES:
        raise ApiError("用户角色无效")
    return role


@router.get("")
def list_users(
    _admin: User = Depends(admin_required),
    db=Depends(get_db),
    page: int = Query(1),
    pageSize: int = Query(10),
    keyword: str = Query(""),
    role: str = Query(""),
):
    page = max(1, page)
    size = max(1, min(pageSize, 100))
    query = db.query(User)
    if keyword:
        like = f"%{keyword.strip()}%"
        query = query.filter(
            or_(
                User.username.like(like),
                User.nickname.like(like),
                User.real_name.like(like),
                User.student_no.like(like),
            )
        )
    if role:
        if role not in VALID_ROLES:
            raise ApiError("用户角色无效")
        query = query.filter(User.role == role)
    total = query.count()
    rows = query.order_by(User.id.asc()).offset((page - 1) * size).limit(size).all()
    return ok(
        {
            "items": [user_dict(row) for row in rows],
            "total": total,
            "page": page,
            "pageSize": size,
        }
    )


@router.post("")
def create_user(
    payload: UserCreatePayload,
    _admin: User = Depends(admin_required),
    db=Depends(get_db),
):
    username = _username(payload.username)
    password = payload.password or "123456"
    if len(password) < 6:
        raise ApiError("密码至少 6 位")
    if db.execute(select(User.id).where(User.username == username)).first():
        raise ApiError("用户名已存在", 409, 409)
    user = User(
        username=username,
        password_hash=hash_password(password),
        nickname=(payload.nickname or username).strip(),
        email=payload.email.strip(),
        real_name=payload.realName.strip(),
        student_no=payload.studentNo.strip(),
        class_name=payload.className.strip(),
        role=_role(payload.role),
    )
    db.add(user)
    db.commit()
    return ok(user_dict(user), "创建成功")


@router.put("/{user_id}")
def update_user(
    user_id: int,
    payload: UserUpdatePayload,
    actor: User = Depends(admin_required),
    db=Depends(get_db),
):
    user = db.get(User, user_id)
    if user is None:
        raise ApiError("用户不存在", 404, 404)
    data = payload.model_dump(exclude_unset=True)
    mapping = {
        "nickname": "nickname",
        "email": "email",
        "realName": "real_name",
        "studentNo": "student_no",
        "className": "class_name",
    }
    for key, attr in mapping.items():
        if key in data and data[key] is not None:
            setattr(user, attr, str(data[key]).strip())
    if data.get("role") is not None:
        role = _role(data["role"])
        if user.role == "admin" and role != "admin":
            admins = db.execute(select(User.id).where(User.role == "admin")).all()
            if len(admins) <= 1:
                raise ApiError("不能移除最后一个管理员", 409, 409)
        if actor.id == user.id and role != "admin":
            raise ApiError("不能移除自己的管理员权限", 403, 403)
        user.role = role
    if data.get("password"):
        password = str(data["password"])
        if len(password) < 6:
            raise ApiError("密码至少 6 位")
        user.password_hash = hash_password(password)
    db.commit()
    return ok(user_dict(user), "更新成功")


@router.delete("/{user_id}")
def delete_user(
    user_id: int,
    actor: User = Depends(admin_required),
    db=Depends(get_db),
):
    user = db.get(User, user_id)
    if user is None:
        raise ApiError("用户不存在", 404, 404)
    if actor.id == user.id:
        raise ApiError("不能删除当前登录的管理员", 409, 409)
    if user.role == "admin":
        admins = db.execute(select(User.id).where(User.role == "admin")).all()
        if len(admins) <= 1:
            raise ApiError("不能删除最后一个管理员", 409, 409)
    has_submission = db.execute(
        select(Submission.id).where(Submission.user_id == user.id).limit(1)
    ).first()
    has_participation = db.execute(
        select(ContestParticipant.id).where(ContestParticipant.user_id == user.id).limit(1)
    ).first()
    if has_submission or has_participation:
        raise ApiError("用户已有提交或参赛记录，不能删除；可改为 guest 保留历史", 409, 409)
    db.delete(user)
    db.commit()
    return ok(None, "删除成功")


def _pick(row: dict, *names: str) -> str:
    for name in names:
        value = row.get(name)
        if value is not None and str(value).strip() != "":
            return str(value).strip()
    return ""


@router.post("/import")
async def import_users(
    file: UploadFile = File(...),
    _admin: User = Depends(admin_required),
    db=Depends(get_db),
):
    raw = await file.read(2 * 1024 * 1024 + 1)
    if len(raw) > 2 * 1024 * 1024:
        raise ApiError("CSV 文件超过 2 MB 限制", 413, 413)
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise ApiError("CSV 必须是 UTF-8 编码") from exc

    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames:
        raise ApiError("CSV 缺少表头")

    created = skipped = 0
    errors: list[str] = []
    seen: set[str] = set()
    rows = 0
    for line_no, row in enumerate(reader, start=2):
        rows += 1
        if rows > 2000:
            errors.append("CSV 行数超过 2000，剩余行已忽略")
            break
        username_raw = _pick(row, "username", "用户名", "账号")
        if not username_raw:
            continue
        try:
            username = _username(username_raw)
        except ApiError as exc:
            errors.append(f"第 {line_no} 行: {exc.message}")
            continue
        if username in seen or db.execute(
            select(User.id).where(User.username == username)
        ).first():
            skipped += 1
            seen.add(username)
            continue
        seen.add(username)
        password = _pick(row, "password", "密码") or "123456"
        if len(password) < 6:
            errors.append(f"第 {line_no} 行: 密码少于 6 位")
            continue
        nickname = _pick(row, "nickname", "姓名", "昵称") or username
        db.add(
            User(
                username=username,
                password_hash=hash_password(password),
                nickname=nickname,
                real_name=_pick(row, "real_name", "realName", "姓名"),
                student_no=_pick(row, "student_no", "studentNo", "学号"),
                class_name=_pick(row, "class_name", "className", "班级"),
                email=_pick(row, "email", "邮箱"),
                role="student",
            )
        )
        created += 1

    db.commit()
    return ok(
        {"created": created, "skipped": skipped, "errors": errors[:50]},
        f"导入完成：新建 {created}，跳过 {skipped}",
    )
