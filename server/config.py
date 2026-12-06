import os

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass


class Config:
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
    JUDGE_POLL_INTERVAL = int(os.environ.get("QWOJ_JUDGE_POLL_INTERVAL", "5"))
    JUDGE_TIMEOUT_SECONDS = int(os.environ.get("QWOJ_JUDGE_TIMEOUT", "900"))
    MAX_SOURCE_BYTES = int(os.environ.get("QWOJ_MAX_SOURCE_BYTES", str(256 * 1024)))

    ADMIN_USERNAME = os.environ.get("QWOJ_ADMIN_USERNAME", "admin")
    ADMIN_PASSWORD = os.environ.get("QWOJ_ADMIN_PASSWORD", "admin123")
