import os

from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS
from flask_jwt_extended import JWTManager

from .config import Config
from .extensions import db, jwt
from .utils import ApiError, fail


def create_app(config_object=None):
    app = Flask(__name__, instance_relative_config=True)
    app.config.from_object(Config)
    if isinstance(config_object, dict):
        app.config.update(config_object)
    elif config_object is not None:
        app.config.from_object(config_object)

    Config.validate(app.config)
    os.makedirs(app.instance_path, exist_ok=True)

    db.init_app(app)
    jwt.init_app(app)
    CORS(app, resources={r"/api/*": {"origins": "*"}}, expose_headers=["Content-Disposition"])

    from .api import register_blueprints
    register_blueprints(app)
    _register_jwt_handlers(app)
    _register_error_handlers(app)
    _register_spa(app)

    with app.app_context():
        db.create_all()
        from .seed import ensure_seed
        ensure_seed()

    if (
        app.config.get("JUDGE_ENABLED")
        and app.config.get("JUDGE_WORKER_ENABLED")
        and not app.config.get("TESTING")
    ):
        from .services.judge_worker import start_worker
        start_worker(app)

    return app


def _register_jwt_handlers(app):
    @jwt.unauthorized_loader
    def unauthorized(reason):
        return fail("请先登录", 401, 401)

    @jwt.invalid_token_loader
    def invalid(reason):
        return fail("登录凭证无效", 401, 401)

    @jwt.expired_token_loader
    def expired(header, payload):
        return fail("登录已过期，请重新登录", 401, 401)


def _register_error_handlers(app):
    @app.errorhandler(ApiError)
    def handle_api_error(exc):
        return fail(exc.message, exc.code, exc.status)

    @app.errorhandler(404)
    def handle_404(exc):
        if request.path.startswith("/api/"):
            return fail("接口不存在", 404, 404)
        return exc

    @app.errorhandler(Exception)
    def handle_exception(exc):
        app.logger.exception("unhandled error")
        if app.config.get("TESTING"):
            raise exc
        return fail("服务器内部错误", 500, 500)


def _register_spa(app):
    dist = os.path.abspath(os.path.join(app.root_path, "..", "dist"))

    @app.get("/")
    def index():
        if os.path.exists(os.path.join(dist, "index.html")):
            return send_from_directory(dist, "index.html")
        return jsonify({"name": "QWOJ API", "status": "ok"})

    @app.get("/<path:path>")
    def spa(path):
        if path.startswith("api/"):
            return fail("接口不存在", 404, 404)
        target = os.path.join(dist, path)
        if os.path.isfile(target):
            return send_from_directory(dist, path)
        if os.path.exists(os.path.join(dist, "index.html")):
            return send_from_directory(dist, "index.html")
        return fail("前端尚未构建", 404, 404)
