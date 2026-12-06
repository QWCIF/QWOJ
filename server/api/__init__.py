def register_blueprints(app):
    from .auth import bp as auth_bp
    from .problems import bp as problems_bp
    from .problem_source import bp as problem_source_bp
    from .judge import bp as judge_bp
    from .submissions import bp as submissions_bp
    from .contests import bp as contests_bp
    from .rankings import bp as rankings_bp
    from .announcements import bp as announcements_bp
    from .users import bp as users_bp

    app.register_blueprint(auth_bp)
    app.register_blueprint(problems_bp)
    app.register_blueprint(problem_source_bp)
    app.register_blueprint(judge_bp)
    app.register_blueprint(submissions_bp)
    app.register_blueprint(contests_bp)
    app.register_blueprint(rankings_bp)
    app.register_blueprint(announcements_bp)
    app.register_blueprint(users_bp)

    @app.get("/api/health")
    def health():
        from ..utils import ok
        return ok({"status": "ok"})
