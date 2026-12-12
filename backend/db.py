"""数据库连接与会话管理。"""


from fastapi import Request
from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from sqlalchemy.pool import StaticPool


class Base(DeclarativeBase):
    pass


class Database:
    """一个应用实例对应一个 Database；测试可以很方便地换 SQLite 文件或内存库。"""

    def __init__(self, url: str):
        is_sqlite = url.startswith("sqlite")
        connect_args = {"check_same_thread": False, "timeout": 15} if is_sqlite else {}
        engine_kwargs = {"future": True, "connect_args": connect_args}
        if url in {"sqlite://", "sqlite:///:memory:"} or url.endswith(":memory:"):
            # 内存库必须共享同一个连接，否则每个线程看到的是不同的空库
            engine_kwargs["poolclass"] = StaticPool
        self.engine = create_engine(url, **engine_kwargs)
        if is_sqlite:
            @event.listens_for(self.engine, "connect")
            def _sqlite_pragmas(dbapi_connection, _record):
                cursor = dbapi_connection.cursor()
                try:
                    cursor.execute("PRAGMA foreign_keys=ON")
                    cursor.execute("PRAGMA journal_mode=WAL")
                    cursor.execute("PRAGMA busy_timeout=15000")
                finally:
                    cursor.close()

        self.session_factory = sessionmaker(
            bind=self.engine,
            autoflush=False,
            expire_on_commit=False,
            future=True,
        )

    def create_all(self) -> None:
        # 确保模型已经导入，再建表
        from . import models  # noqa: F401

        Base.metadata.create_all(self.engine)

    def drop_all(self) -> None:
        Base.metadata.drop_all(self.engine)

    def session(self):
        return self.session_factory()


def get_db(request: Request):  # FastAPI 依赖
    database: Database = request.app.state.db
    session = database.session()
    try:
        yield session
    finally:
        session.close()
