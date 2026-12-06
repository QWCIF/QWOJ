import base64
import io
import json
import zipfile

from server.extensions import db
from server.models import Contest, ContestParticipant, ContestProblem, Problem, Submission, User
from server.services import judge_worker
from server.timeutil import utcnow
from datetime import timedelta


class EndToEndFakeClient:
    def __init__(self):
        self.external_id = None
        self.payload = None

    def list_runs(self, repo):
        return [{"id": 9901, "event": "repository_dispatch",
                 "display_title": f"Judge sub {self.external_id} (#1)",
                 "status": "completed", "conclusion": "success", "run_number": 1}]

    def get_run(self, repo, run_id):
        return {"id": 9901, "status": "completed", "conclusion": "success", "run_number": 1,
                "display_title": f"Judge sub {self.external_id} (#1)"}

    def list_artifacts(self, repo, run_id):
        return [{"id": 9902, "name": "result-u2-E2E-1", "expired": False}]

    def download_artifact(self, repo, artifact_id):
        raw = io.BytesIO()
        with zipfile.ZipFile(raw, "w") as archive:
            archive.writestr("result.json", json.dumps({
                "verdict": "AC", "score": 100, "max_time_ms": 4, "max_mem_kb": 1024,
                "tests": [{"name": "1", "verdict": "AC", "score": 100}],
            }))
        return raw.getvalue()


def test_submission_dispatch_result_and_ioi_rank_end_to_end(app, client, monkeypatch):
    app.config.update({"JUDGE_ENABLED": True, "GITHUB_TOKEN": "test-token"})
    now = utcnow()
    admin = User.query.filter_by(username="admin").one()
    student = User(username="student-e2e", password_hash="unused", nickname="Contestant")
    problem = Problem(id=990, task_key="E2E", title="E2E", points=100)
    problem.set_json("languages_json", ["cpp14", "python3"])
    contest = Contest(title="E2E contest", start_time=now - timedelta(minutes=5),
                      end_time=now + timedelta(minutes=30), format="ioi")
    db.session.add_all([student, problem, contest])
    db.session.flush()
    db.session.add_all([ContestProblem(contest_id=contest.id, problem_id=problem.id),
                        ContestParticipant(contest_id=contest.id, user_id=student.id)])
    db.session.commit()

    admin_login = client.post("/api/auth/login", json={"username": "admin", "password": "admin123"})
    assert admin_login.status_code == 200
    student_login = client.post("/api/auth/login", json={"username": student.username, "password": "unused"})
    # The test account password is intentionally hashed below to exercise real auth.
    from werkzeug.security import generate_password_hash
    student.password_hash = generate_password_hash("student-password")
    db.session.commit()
    student_login = client.post("/api/auth/login", json={"username": student.username, "password": "student-password"})
    assert student_login.status_code == 200
    headers = {"Authorization": "Bearer " + student_login.json["data"]["token"]}

    fake = EndToEndFakeClient()
    dispatched = {}
    from server.services.github_client import GitHubClient
    def dispatch(self, repo, payload):
        dispatched["repo"] = repo
        dispatched["payload"] = payload
        fake.external_id = payload["client_payload"]["submission_id"]
    monkeypatch.setattr(GitHubClient, "dispatch", dispatch)
    monkeypatch.setattr(judge_worker, "_client", lambda _app: fake)

    response = client.post("/api/judge/submissions", headers=headers, json={
        "problemId": problem.id, "contestId": contest.id, "language": "cpp14",
        "source_content": base64.b64encode(b"int main(){return 0;}").decode("ascii"),
    })
    assert response.status_code == 200
    submission_id = response.json["data"]["submissionId"]
    assert dispatched["repo"] == app.config["QWOI_REPO"]
    assert dispatched["payload"]["client_payload"]["task"] == "E2E"
    assert fake.external_id == Submission.query.get(submission_id).external_id

    with app.app_context():
        judge_worker.tick(app)
    status = client.get(f"/api/judge/submissions/{submission_id}/status", headers=headers)
    assert status.json["data"]["status"] == "accepted"
    result = client.get(f"/api/judge/submissions/{submission_id}/result", headers=headers)
    assert result.status_code == 200
    assert result.json["score"] == 100
    rank = client.get(f"/api/contests/{contest.id}/rank").json["data"]
    assert rank["rows"][0]["username"] == student.username
    assert rank["rows"][0]["totalScore"] == 100
