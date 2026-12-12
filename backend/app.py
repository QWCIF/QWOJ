"""FastAPI 应用工厂。"""


import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

from .config import Settings
from .db import Database
from .errors import ApiError, install_error_handlers
from .routes import register_routers
from .seed import ensure_seed
from .worker import JudgeWorker

logger = logging.getLogger("qwoj")


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings.from_env()
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )

    database = Database(settings.database_url)
    database.create_all()
    with database.session() as session:
        ensure_seed(session, settings)

    worker_holder: dict[str, JudgeWorker | None] = {"worker": None}

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        if settings.judge_enabled and settings.worker_enabled:
            worker = JudgeWorker(settings, database)
            worker.start()
            worker_holder["worker"] = worker
        try:
            yield
        finally:
            worker = worker_holder["worker"]
            if worker is not None:
                worker.stop()

    app = FastAPI(
        title="QWOJ API",
        version="0.2.0",
        description="校内 OJ：题库代理、QWOI 评测调度、IOI 榜单。",
        lifespan=lifespan,
    )
    app.state.settings = settings
    app.state.db = database

    origins = settings.cors_origins or ["*"]
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_credentials="*" not in origins,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["Content-Disposition"],
    )

    install_error_handlers(app)
    register_routers(app)
    _register_spa(app, settings)

    logger.info(
        "QWOJ 启动：mode=%s database=%s frontend=%s",
        settings.judge_mode,
        settings.database_url,
        settings.dist_dir,
    )
    return app


def _register_spa(app: FastAPI, settings: Settings) -> None:
    dist = Path(settings.dist_dir)

    @app.get("/")
    def index():
        index_file = dist / "index.html"
        if index_file.is_file():
            return FileResponse(index_file)
        return JSONResponse(
            {
                "name": "QWOJ API",
                "version": "0.2.0",
                "message": "前端尚未构建，API 可用；文档见 /docs",
            }
        )

    @app.get("/{full_path:path}")
    def spa(full_path: str):
        if full_path == "api" or full_path.startswith("api/"):
            raise ApiError("接口不存在", 404, 404)
        if dist.is_dir():
            root = dist.resolve()
            candidate = (dist / full_path).resolve()
            try:
                inside = candidate.is_relative_to(root)
            except AttributeError:  # pragma: no cover - Python < 3.9
                inside = str(candidate).startswith(str(root) + os.sep)
            if inside and candidate.is_file():
                return FileResponse(candidate)
            index_file = dist / "index.html"
            if index_file.is_file():
                return FileResponse(index_file)
        raise ApiError("前端尚未构建，请先执行 npm run build", 404, 404)
