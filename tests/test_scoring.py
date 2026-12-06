import json
from datetime import timedelta

from server.extensions import db
from server.models import Contest, ContestParticipant, ContestProblem, Problem, Submission, User
from server.timeutil import utcnow


def test_contest_policy_includes_language_freeze_and_contest_time(app):
    now = utcnow()
    user = User(username="policy", password_hash="x", nickname="Policy")
    problem = Problem(id=301, task_key="POLICY", title="Policy", points=250)
    contest = Contest(
        title="IOI policy",
        start_time=now - timedelta(hours=2),
        end_time=now + timedelta(hours=1),
        format="ioi",
        freeze_at=now - timedelta(minutes=5),
    )
    db.session.add_all([user, problem, contest])
    db.session.flush()
    db.session.add_all([
        ContestParticipant(contest_id=contest.id, user_id=user.id),
        ContestProblem(contest_id=contest.id, problem_id=problem.id, ordinal=0),
        Submission(
            external_id="policy-submission",
            problem_id=problem.id,
            contest_id=contest.id,
            user_id=user.id,
            language="cpp14",
            qwoi_lang="cpp14",
            code="",
            status="accepted",
            score=300,
            created_at=now - timedelta(minutes=10),
        ),
    ])
    db.session.commit()

    from server.services.scoring import contest_rank

    result = contest_rank(contest.id, now=now)
    assert result["frozen"] is True
    assert result["problems"] == [{"id": problem.id, "title": "Policy", "points": 250}]
    assert result["rows"][0]["totalScore"] == 250
    assert json.loads(json.dumps(result))["frozen"] is True
