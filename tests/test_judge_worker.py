import io
import json
import zipfile

from server.models import JudgeRun, Problem, Submission, User
from server.services import judge_worker


class FakeClient:
    def __init__(self, runs=None, result=None):
        self.runs = runs or []
        self.result = result

    def list_runs(self, repo):
        return self.runs

    def get_run(self, repo, run_id):
        return {"id": int(run_id), "status": "completed", "conclusion": "success", "run_number": 4,
                "display_title": "Judge sub ext-1 (#4)"}

    def list_artifacts(self, repo, run_id):
        return [{"id": 88, "name": "result-u1-TASK-4", "expired": False}]

    def download_artifact(self, repo, artifact_id):
        data = io.BytesIO()
        with zipfile.ZipFile(data, "w") as archive:
            archive.writestr("result.json", json.dumps(self.result))
        return data.getvalue()


def test_run_binding_uses_submission_marker_not_latest_run(app, monkeypatch):
    with app.app_context():
        user = User(id=1, username="u", password_hash="x")
        problem = Problem(id=2, task_key="TASK", title="Task")
        sub = Submission(id=3, external_id="ext-1", problem_id=2, user_id=1,
                         language="cpp14", qwoi_lang="cpp14", code="", status="pending")
        from server.extensions import db
        db.session.add_all([user, problem, sub])
        db.session.commit()
        fake = FakeClient(runs=[
            {"id": 100, "event": "repository_dispatch", "display_title": "Judge sub other (#1)",
             "status": "completed", "run_number": 1},
            {"id": 101, "event": "repository_dispatch", "display_title": "Judge sub ext-1 (#2)",
             "status": "queued", "run_number": 2},
        ])
        judge_worker._bind_runs(app, fake)
        assert sub.github_run_id == "101"
        assert sub.status == "pending"
        assert JudgeRun.query.filter_by(submission_id=sub.id).one().run_number == 2


def test_bad_or_missing_result_fails_terminally(app, monkeypatch):
    with app.app_context():
        from server.extensions import db
        user = User(id=1, username="u", password_hash="x")
        problem = Problem(id=2, task_key="TASK", title="Task")
        sub = Submission(id=3, external_id="ext-1", problem_id=2, user_id=1, github_run_id="101",
                         language="cpp14", qwoi_lang="cpp14", code="", status="judging")
        db.session.add_all([user, problem, sub])
        db.session.commit()
        fake = FakeClient(result={"verdict": "AC", "score": float("nan")})
        judge_worker._load_result(app, fake, sub)
        assert sub.status == "system_error"
        assert sub.result_json
        assert json.loads(sub.result_json)["verdict"] == "IE"
