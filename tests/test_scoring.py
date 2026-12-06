from datetime import timedelta

from server.extensions import db
from server.models import Contest, ContestParticipant, ContestProblem, Problem, Submission, User
from server.services.scoring import contest_rank
from server.timeutil import utcnow


def test_highest_score_per_problem_and_rank(app):
    u1 = User(id=101, username="alice", password_hash="x", nickname="alice")
    u2 = User(id=102, username="bob", password_hash="x", nickname="bob")
    p1 = Problem(id=111, task_key="A", title="A", points=100)
    p2 = Problem(id=112, task_key="B1", title="B1", points=100)
    now = utcnow()
    contest = Contest(title="t", start_time=now - timedelta(hours=1), end_time=now + timedelta(hours=1))
    db.session.add_all([u1, u2, p1, p2, contest])
    db.session.flush()
    db.session.add_all([
        ContestProblem(contest_id=contest.id, problem_id=p1.id, ordinal=0),
        ContestProblem(contest_id=contest.id, problem_id=p2.id, ordinal=1),
        ContestParticipant(contest_id=contest.id, user_id=u1.id),
        ContestParticipant(contest_id=contest.id, user_id=u2.id),
        Submission(external_id="a1", problem_id=p1.id, contest_id=contest.id, user_id=u1.id,
                   language="cpp14", qwoi_lang="cpp14", code="", status="wrong_answer", score=40,
                   created_at=now - timedelta(minutes=30)),
        Submission(external_id="a2", problem_id=p1.id, contest_id=contest.id, user_id=u1.id,
                   language="cpp14", qwoi_lang="cpp14", code="", status="accepted", score=100,
                   created_at=now - timedelta(minutes=20)),
        Submission(external_id="b1", problem_id=p1.id, contest_id=contest.id, user_id=u2.id,
                   language="cpp14", qwoi_lang="cpp14", code="", status="accepted", score=100,
                   created_at=now - timedelta(minutes=10)),
        Submission(external_id="b2", problem_id=p2.id, contest_id=contest.id, user_id=u2.id,
                   language="cpp14", qwoi_lang="cpp14", code="", status="accepted", score=60,
                   created_at=now - timedelta(minutes=5)),
    ])
    db.session.commit()

    data = contest_rank(contest.id, now=now)
    assert [p["id"] for p in data["problems"]] == [111, 112]
    by_user = {row["username"]: row for row in data["rows"]}
    assert by_user["alice"]["totalScore"] == 100
    assert by_user["alice"]["cells"][0]["score"] == 100
    assert by_user["alice"]["cells"][0]["attempts"] == 2
    assert by_user["bob"]["totalScore"] == 160
    assert by_user["bob"]["rank"] == 1
    assert by_user["alice"]["rank"] == 2


def test_freeze_hides_after_freeze_until_contest_ends(app):
    now = utcnow()
    user = User(username="frozen", password_hash="x", nickname="Frozen")
    problem = Problem(task_key="FREEZE", title="Freeze", points=100)
    contest = Contest(title="f", start_time=now - timedelta(hours=2), end_time=now + timedelta(hours=1),
                      freeze_at=now - timedelta(minutes=10))
    db.session.add_all([user, problem, contest])
    db.session.flush()
    db.session.add_all([
        ContestProblem(contest_id=contest.id, problem_id=problem.id),
        ContestParticipant(contest_id=contest.id, user_id=user.id),
        Submission(external_id="before", problem_id=problem.id, contest_id=contest.id, user_id=user.id,
                   language="cpp14", qwoi_lang="cpp14", code="", status="accepted", score=20,
                   created_at=now - timedelta(minutes=20)),
        Submission(external_id="after", problem_id=problem.id, contest_id=contest.id, user_id=user.id,
                   language="cpp14", qwoi_lang="cpp14", code="", status="accepted", score=100,
                   created_at=now - timedelta(minutes=5)),
    ])
    db.session.commit()
    frozen = contest_rank(contest.id, now=now)
    assert frozen["frozen"] is True
    assert frozen["rows"][0]["totalScore"] == 20
    revealed = contest_rank(contest.id, now=contest.end_time + timedelta(seconds=1))
    assert revealed["frozen"] is False
    assert revealed["rows"][0]["totalScore"] == 100


def test_out_of_contest_and_pending_submissions_do_not_score(app):
    now = utcnow()
    user = User(username="valid", password_hash="x", nickname="Valid")
    problem = Problem(task_key="TIME", title="Time", points=100)
    contest = Contest(title="t", start_time=now - timedelta(hours=1), end_time=now + timedelta(hours=1))
    db.session.add_all([user, problem, contest])
    db.session.flush()
    db.session.add_all([
        ContestProblem(contest_id=contest.id, problem_id=problem.id),
        ContestParticipant(contest_id=contest.id, user_id=user.id),
        Submission(external_id="pending", problem_id=problem.id, contest_id=contest.id, user_id=user.id,
                   language="cpp14", qwoi_lang="cpp14", code="", status="pending", score=100, created_at=now),
        Submission(external_id="outside", problem_id=problem.id, contest_id=contest.id, user_id=user.id,
                   language="cpp14", qwoi_lang="cpp14", code="", status="accepted", score=100,
                   created_at=contest.start_time - timedelta(seconds=1)),
    ])
    db.session.commit()
    result = contest_rank(contest.id, now=now)
    assert result["rows"][0]["totalScore"] == 0
    assert result["rows"][0]["cells"][0]["attempts"] == 0
