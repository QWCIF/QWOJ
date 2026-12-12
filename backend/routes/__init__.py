"""路由注册。"""


from fastapi import Request

from ..errors import ok


def register_routers(app) -> None:
    from . import (
        announcements,
        auth,
        contests,
        judge,
        problems,
        rankings,
        submissions,
        users,
    )

    for module in (
        auth,
        problems,
        contests,
        judge,
        submissions,
        users,
        announcements,
        rankings,
    ):
        app.include_router(module.router)

    @app.get("/api/health")
    def health():
        return ok({"status": "ok"})

    @app.get("/api/stats")
    def stats(request: Request):
        from sqlalchemy import func, select

        from ..models import Contest, Problem, Submission, User

        session = request.app.state.db.session()
        try:
            def count(model):
                return int(session.execute(select(func.count()).select_from(model)).scalar() or 0)

            return ok(
                {
                    "problems": count(Problem),
                    "contests": count(Contest),
                    "users": count(User),
                    "submissions": count(Submission),
                }
            )
        finally:
            session.close()
