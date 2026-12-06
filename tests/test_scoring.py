from datetime import timedelta

from server.extensions import db
from server.models import Contest, ContestParticipant, ContestProblem, Problem, Submission, User
from server.services.scoring import contest_rank
from server.timeutil import utcnow


def make_user(username, uid=None):
    user = User(id=uid, username=username, password_hash="x", nickname=username)
    db.session.add(user)
    return user


def make_problem(pid, key):
    problem = Problem(id=pid, task_key=key, title=key, points=100)
    db.session.add(problem)
    return problem


def test_highest_score_per_problem_and_rank(app):
    u1 = make_user("alice", 101)
    u2 = make_user("bob", 102)
    p1 = make_problem(111, "A")
    p2 = make_problem(112, "B1")
    now = utcnow()
    contest = Contest(title="t", start_time=now - timedelta(hours=1), end_time=now + timedelta(hours=1))
    db.session.add(contest)
    db.session.flush()
    db.session.add_all([
        ContestProblem(contest_id=contest.id, problem_id=p1.id, ordinal=0),
        ContestProblem(contest_id=contest.id, problem_id=p2.id, ordinal=1),
        ContestParticipant(contest_id=contest.id, user_id=u1.id),
        ContestParticipant(contest_id=contest.id, user_id=u2.id),
    ])
    db.session.add_all([
        Submission(external_id="a1", problem_id=p1.id, contest_id=contest.id, user_id=u1.id,
                   language="cpp14", qwoi_lang="cpp14", code="", status="wrong_answer",
                   score=40, created_at=now - timedelta(minutes=30)),
        Submission(external_id="a2", problem_id=p1.id, contest_id=contest.id, user_id=u1.id,
                   language="cpp14", qwoi_lang="cpp14", code="", status="accepted",
                   score=100, created_at=now - timedelta(minutes=20)),
        Submission(external_id="b1", problem_id=p1.id, contest_id=contest.id, user_id=u2.id,
                   language="cpp14", qwoi_lang="cpp14", code="", status="accepted",
                   score=100, created_at=now - timedelta(minutes=10)),
        Submission(external_id="b2", problem_id=p2.id, contest_id=contest.id, user_id=u2.id,
                   language="cpp14", qwoi_lang="cpp14", code="", status="accepted",
                   score=60, created_at=now - timedelta(minutes=5)),
    ])
    db.session.commit()

    data = contest_rank(contest.id)
    assert [p["id"] for p in data["problems"]] == [111, 112]
    by_user = {row["username"]: row for row in data["rows"]}
    assert by_user["alice"]["totalScore"] == 100
    assert by_user["alice"]["cells"][0]["score"] == 100
    assert by_user["alice"]["cells"][0]["attempts"] == 2
    assert by_user["bob"]["totalScore"] == 160
    assert by_user["bob"]["rank"] == 1
    assert by_user["alice"]["rank"] == 2
