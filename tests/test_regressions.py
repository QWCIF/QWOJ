from flask import current_app

from ..models import Contest, ContestParticipant, ContestProblem, Problem, Submission, User
from ..timeutil import utcnow


def test_production_config_is_validated_on_app_creation():
    from server import create_app
    try:
        create_app({"ENVIRONMENT": "production", "TESTING": True,
                    "SECRET_KEY": "qwoj-dev-secret-change-me", "JWT_SECRET_KEY": "change-me-too",
                    "ADMIN_PASSWORD": "admin123", "SQLALCHEMY_DATABASE_URI": "sqlite:///:memory:"})
    except RuntimeError as exc:
        assert "QWOJ_SECRET_KEY" in str(exc)
    else:
        raise AssertionError("unsafe production config must be rejected")


def test_app_does_not_start_worker_when_worker_disabled(monkeypatch):
    from server import create_app
    from server.services import judge_worker
    started = []
    monkeypatch.setattr(judge_worker, "start_worker", lambda app: started.append(True))
    create_app({"TESTING": False, "JUDGE_ENABLED": True, "JUDGE_WORKER_ENABLED": False,
                "SQLALCHEMY_DATABASE_URI": "sqlite:///:memory:", "ADMIN_PASSWORD": "test-password"})
    assert started == []


def test_worker_times_out_pending_without_github_token(app):
    from datetime import timedelta
    from server.extensions import db
    from server.models import Problem, Submission, User
    from server.services.judge_worker import tick
    from server.timeutil import utcnow
    user = User(username="timeout-user", password_hash="x")
    problem = Problem(id=902, task_key="TIMEOUT", title="Timeout")
    db.session.add_all([user, problem])
    db.session.flush()
    sub = Submission(external_id="timeout-sub", problem_id=problem.id, user_id=user.id,
                     language="cpp14", qwoi_lang="cpp14", code="", status="pending",
                     created_at=utcnow() - timedelta(seconds=60))
    db.session.add(sub)
    db.session.commit()
    app.config.update({"GITHUB_TOKEN": "", "JUDGE_TIMEOUT_SECONDS": 30})
    tick(app)
    db.session.refresh(sub)
    assert sub.status == "system_error"
    assert sub.verdict == "IE"


def test_csv_import_skips_duplicate_rows_and_export_roundtrip(client, app):
    import io
    from tests.test_contests_api import login
    headers = login(client)
    csv_data = "username,password,nickname,real_name,student_no,class_name\\nalice,secret1,Alice,张三,001,高一\\nalice,secret2,Alice2,张三,001,高一\\n"
    response = client.post("/api/users/import", headers=headers,
                           data={"file": (io.BytesIO(csv_data.encode("utf-8")), "students.csv")},
                           content_type="multipart/form-data")
    assert response.status_code == 200
    assert response.json["data"] == {"created": 1, "skipped": 1}

    from datetime import timedelta
    from server.extensions import db
    from server.models import Contest, ContestProblem, Problem, Submission, User
    now = utcnow()
    user = User.query.filter_by(username="alice").one()
    problem = Problem(id=903, task_key="CSV", title="CSV", points=50)
    contest = Contest(title="CSV contest", start_time=now - timedelta(hours=1), end_time=now + timedelta(hours=1))
    db.session.add_all([problem, contest])
    db.session.flush()
    db.session.add_all([ContestProblem(contest_id=contest.id, problem_id=problem.id),
                        Submission(external_id="csv-score", problem_id=problem.id, contest_id=contest.id,
                                   user_id=user.id, language="cpp14", qwoi_lang="cpp14", code="",
                                   status="accepted", score=50, created_at=now)])
    db.session.commit()
    exported = client.get(f"/api/contests/{contest.id}/export.csv", headers=headers)
    assert exported.status_code == 200
    assert "001" in exported.data.decode("utf-8-sig")
    assert "50" in exported.data.decode("utf-8-sig")


def test_ioi_rank_uses_later_best_score_achievement_and_excludes_end_boundary(app):
    from datetime import timedelta
    from server.extensions import db
    from server.models import Contest, ContestProblem, Problem, Submission, User
    now = utcnow()
    user = User(username="tie-user", password_hash="x")
    problem = Problem(id=904, task_key="TIE", title="Tie", points=100)
    contest = Contest(title="Tie", start_time=now - timedelta(hours=1), end_time=now + timedelta(hours=1))
    db.session.add_all([user, problem, contest])
    db.session.flush()
    db.session.add(ContestProblem(contest_id=contest.id, problem_id=problem.id))
    db.session.add_all([
        Submission(external_id="tie-early", problem_id=problem.id, contest_id=contest.id, user_id=user.id,
                   language="cpp14", qwoi_lang="cpp14", code="", status="accepted", score=50,
                   created_at=now - timedelta(minutes=5)),
        Submission(external_id="tie-late", problem_id=problem.id, contest_id=contest.id, user_id=user.id,
                   language="cpp14", qwoi_lang="cpp14", code="", status="accepted", score=50,
                   created_at=now - timedelta(minutes=1)),
        Submission(external_id="tie-after-end", problem_id=problem.id, contest_id=contest.id, user_id=user.id,
                   language="cpp14", qwoi_lang="cpp14", code="", status="accepted", score=100,
                   created_at=contest.end_time),
    ])
    db.session.commit()
    from server.services.scoring import contest_rank
    result = contest_rank(contest.id, now=now)
    assert result["rows"][0]["totalScore"] == 50
    assert result["rows"][0]["cells"][0]["submitTime"].endswith("Z")
