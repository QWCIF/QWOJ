import os
import warnings

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass


class Config:
    ENVIRONMENT = os.environ.get("QWOJ_ENV", "development").lower()
    SECRET_KEY = os.environ.get("QWOJ_SECRET_KEY", "qwoj-dev-secret-change-me")
    JWT_SECRET_KEY = os.environ.get("QWOJ_JWT_SECRET", SECRET_KEY)
    JWT_ACCESS_TOKEN_EXPIRES = int(os.environ.get("QWOJ_TOKEN_HOURS", "12")) * 3600
    SQLALCHEMY_DATABASE_URI = os.environ.get("QWOJ_DATABASE_URL", "sqlite:///qwoj.db")
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    JSON_AS_ASCII = False
    MAX_CONTENT_LENGTH = 8 * 1024 * 1024

    GITHUB_TOKEN = os.environ.get("QWOJ_GITHUB_TOKEN", "")
    QWOI_REPO = os.environ.get("QWOJ_QWOI_REPO", "QWCIF/qwoi")
    PROBLEMS_REPO = os.environ.get("QWOJ_PROBLEMS_REPO", "QWCIF/qwoi-problems")
    PROBLEMS_REF = os.environ.get("QWOJ_PROBLEMS_REF", "main")
    QWOI_PROBLEM_REF = os.environ.get("QWOJ_QWOI_PROBLEM_REF", "main")

    JUDGE_ENABLED = os.environ.get("QWOJ_JUDGE_ENABLED", "true").lower() != "false"
    JUDGE_POLL_INTERVAL = max(1, int(os.environ.get("QWOJ_JUDGE_POLL_INTERVAL", "5")))
    JUDGE_TIMEOUT_SECONDS = max(30, int(os.environ.get("QWOJ_JUDGE_TIMEOUT", "900")))
    MAX_SOURCE_BYTES = max(1, int(os.environ.get("QWOJ_MAX_SOURCE_BYTES", str(256 * 1024))))
    JUDGE_WORKER_ENABLED = os.environ.get("QWOJ_JUDGE_WORKER_ENABLED", "true").lower() != "false"

    ADMIN_USERNAME = os.environ.get("QWOJ_ADMIN_USERNAME", "admin")
    ADMIN_PASSWORD = os.environ.get("QWOJ_ADMIN_PASSWORD", "admin123")

    @classmethod
    def validate(cls, config):
        environment = str(config.get("ENVIRONMENT", "development")).lower()
        if environment == "production":
            unsafe = []
            if config.get("SECRET_KEY") in (None, "", "qwoj-dev-secret-change-me"):
                unsafe.append("QWOJ_SECRET_KEY")
            if config.get("JWT_SECRET_KEY") in (None, "", "qwoj-dev-secret-change-me", "change-me-too"):
                unsafe.append("QWOJ_JWT_SECRET")
            if config.get("ADMIN_PASSWORD") in (None, "", "admin123", "123456"):
                unsafe.append("QWOJ_ADMIN_PASSWORD")
            if unsafe:
                raise RuntimeError("生产环境必须设置强随机密钥和管理员密码: " + ", ".join(unsafe))
        elif config.get("ADMIN_PASSWORD") == "admin123":
            warnings.warn("正在使用默认管理员口令；部署前请设置 QWOJ_ADMIN_PASSWORD", RuntimeWarning)
