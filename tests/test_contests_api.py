from datetime import timedelta

from server.extensions import db
from server.models import Problem, Submission
from server.timeutil import utcnow


def login(client, username="admin", password="admin123"):
    r = client.post("/api/auth/login", json={"username": username, "password": password}).json
    return {"Authorization": "Bearer " + r["data"]["token"]}


def test_contest_rank_and_export(client, app):
    h = login(client)
    with app.app_context():
        db.session.add(Problem(id=999, task_key="TEST", title="T", points=100))
        db.session.commit()
    student = client.post("/api/users", headers=h, json={
        "username": "alice", "password": "alice123", "nickname": "Alice",
        "realName": "张三", "studentNo": "2026001", "className": "高一1班",
    }).json["data"]
    problems = client.get("/api/problems?pageSize=10").json["data"]["items"]
    assert problems
    pid = problems[0]["id"]
    now = utcnow()
    contest = client.post("/api/contests", headers=h, json={
        "title": "测试赛", "description": "d",
        "startTime": (now - timedelta(hours=1)).isoformat() + "Z",
        "endTime": (now + timedelta(hours=1)).isoformat() + "Z",
        "format": "ioi", "problemIds": [pid], "languages": ["cpp14", "python3"],
    }).json["data"]
    client.post(f"/api/contests/{contest['id']}/participants", headers=h,
                json={"userIds": [student["id"]]})
    with app.app_context():
        db.session.add(Submission(
            external_id="rank-1", problem_id=pid, contest_id=contest["id"],
            user_id=student["id"], language="cpp14", qwoi_lang="cpp14", code="",
            status="accepted", score=100, created_at=now,
        ))
        db.session.commit()
    rank = client.get(f"/api/contests/{contest['id']}/rank").json["data"]
    assert rank["format"] == "ioi"
    assert rank["rows"][0]["username"] == "alice"
    assert rank["rows"][0]["totalScore"] == 100
    csv = client.get(f"/api/contests/{contest['id']}/export.csv", headers=h)
    assert csv.status_code == 200
    assert "2026001" in csv.data.decode("utf-8-sig")
