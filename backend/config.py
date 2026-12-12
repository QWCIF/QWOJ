"""运行配置：全部来自环境变量，支持 .env（python-dotenv 可选）。"""


import os
from dataclasses import dataclass, field
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent

DEFAULT_SECRET = "qwoj-dev-secret-change-me"
DEFAULT_ADMIN_PASSWORD = "admin123"
WEAK_SECRETS = {"", DEFAULT_SECRET, "change-me", "secret", "qwoj"}
WEAK_PASSWORDS = {"", DEFAULT_ADMIN_PASSWORD, "123456", "password", "admin", "change-me-admin-password"}


def _load_dotenv() -> None:
    try:
        from dotenv import load_dotenv
    except ImportError:  # pragma: no cover - 依赖可选
        return
    # 已存在的环境变量优先，.env 只做兜底
    load_dotenv(REPO_ROOT / ".env", override=False)


def _env_bool(name: str, default: bool) -> bool:
    raw = os.environ.get(name)
    if raw is None or raw.strip() == "":
        return default
    return raw.strip().lower() not in {"0", "false", "no", "off"}


def _env_int(name: str, default: int, minimum: int | None = None) -> int:
    raw = os.environ.get(name)
    try:
        value = int(raw) if raw not in (None, "") else default
    except (TypeError, ValueError):
        value = default
    if minimum is not None:
        value = max(minimum, value)
    return value


def _env_path(name: str) -> str:
    raw = os.environ.get(name, "").strip()
    if not raw:
        return ""
    return str(Path(raw).expanduser().resolve())


@dataclass
class Settings:
    """应用配置。字段名与含义见 docs/BACKEND.md。"""

    environment: str = "development"
    secret_key: str = DEFAULT_SECRET
    database_url: str = f"sqlite:///{REPO_ROOT / 'qwoj.db'}"
    token_hours: int = 12

    admin_username: str = "admin"
    admin_password: str = DEFAULT_ADMIN_PASSWORD
    allow_registration: bool = True

    # --- 评测 ---
    judge_enabled: bool = True
    judge_mode: str = "github"  # github | local
    worker_enabled: bool = True
    poll_interval: int = 5
    judge_timeout: int = 900
    max_source_bytes: int = 40 * 1024
    min_submit_interval: int = 3

    # --- 题库 / 评测机仓库 ---
    github_token: str = ""
    github_api: str = "https://api.github.com"
    qwoi_repo: str = "QWCIF/qwoi"
    problems_repo: str = "QWCIF/qwoi-problems"
    problems_ref: str = "main"
    # 本地已有题库副本时优先读文件系统（开发/离线场景）
    problems_dir: str = ""
    # 本地评测模式下的 qwoi 仓库路径
    qwoi_dir: str = ""

    # --- Web ---
    cors_origins: list[str] = field(default_factory=lambda: [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ])
    dist_dir: str = str(REPO_ROOT / "dist")

    @property
    def is_production(self) -> bool:
        return self.environment.lower() in {"production", "prod"}

    @classmethod
    def from_env(cls) -> "Settings":
        _load_dotenv()

        origins_raw = os.environ.get(
            "QWOJ_CORS_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173",
        )
        origins = [item.strip() for item in origins_raw.split(",") if item.strip()]

        judge_mode = os.environ.get("QWOJ_JUDGE_MODE", "github").strip().lower()
        if judge_mode not in {"github", "local"}:
            judge_mode = "github"

        settings = cls(
            environment=os.environ.get("QWOJ_ENV", "development").strip().lower(),
            secret_key=os.environ.get("QWOJ_SECRET_KEY", DEFAULT_SECRET),
            database_url=os.environ.get(
                "QWOJ_DATABASE_URL", f"sqlite:///{REPO_ROOT / 'qwoj.db'}"
            ),
            token_hours=_env_int("QWOJ_TOKEN_HOURS", 12, 1),
            admin_username=os.environ.get("QWOJ_ADMIN_USERNAME", "admin").strip() or "admin",
            admin_password=os.environ.get("QWOJ_ADMIN_PASSWORD", DEFAULT_ADMIN_PASSWORD),
            allow_registration=_env_bool("QWOJ_ALLOW_REGISTRATION", True),
            judge_enabled=_env_bool("QWOJ_JUDGE_ENABLED", True),
            judge_mode=judge_mode,
            worker_enabled=_env_bool("QWOJ_JUDGE_WORKER_ENABLED", True),
            poll_interval=_env_int("QWOJ_JUDGE_POLL_INTERVAL", 5, 1),
            judge_timeout=_env_int("QWOJ_JUDGE_TIMEOUT", 900, 30),
            max_source_bytes=_env_int("QWOJ_MAX_SOURCE_BYTES", 40 * 1024, 1024),
            min_submit_interval=_env_int("QWOJ_MIN_SUBMIT_INTERVAL", 3, 0),
            github_token=os.environ.get("QWOJ_GITHUB_TOKEN", "").strip(),
            github_api=os.environ.get("QWOJ_GITHUB_API", "https://api.github.com").strip(),
            qwoi_repo=os.environ.get("QWOJ_QWOI_REPO", "QWCIF/qwoi").strip(),
            problems_repo=os.environ.get("QWOJ_PROBLEMS_REPO", "QWCIF/qwoi-problems").strip(),
            problems_ref=os.environ.get("QWOJ_PROBLEMS_REF", "main").strip() or "main",
            problems_dir=_env_path("QWOJ_PROBLEMS_DIR"),
            qwoi_dir=_env_path("QWOJ_QWOI_DIR"),
            cors_origins=origins,
            dist_dir=os.environ.get("QWOJ_DIST_DIR", str(REPO_ROOT / "dist")),
        )
        settings.validate()
        return settings

    def validate(self) -> None:
        """生产环境必须换掉默认凭证；开发环境只告警。"""
        problems: list[str] = []
        secret = (self.secret_key or "").lower()
        password = (self.admin_password or "").lower()
        if (
            secret in WEAK_SECRETS
            or len(secret) < 16
            or "change-me" in secret
            or "changeme" in secret
        ):
            problems.append("QWOJ_SECRET_KEY")
        if (
            password in WEAK_PASSWORDS
            or len(password) < 8
            or "change-me" in password
            or "changeme" in password
        ):
            problems.append("QWOJ_ADMIN_PASSWORD")
        if self.judge_mode == "github" and not self.github_token:
            problems.append("QWOJ_GITHUB_TOKEN（github 模式必需）")
        if self.judge_mode == "local" and not self.qwoi_dir:
            problems.append("QWOJ_QWOI_DIR（local 模式必需）")

        if not problems:
            return
        if self.is_production:
            raise RuntimeError("生产环境配置不安全/不完整: " + ", ".join(problems))
        import warnings

        warnings.warn(
            "开发环境配置提示（生产环境会拒绝启动）: " + ", ".join(problems),
            RuntimeWarning,
            stacklevel=2,
        )
