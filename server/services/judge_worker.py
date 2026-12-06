import json
import math
import threading
import time
import traceback
from datetime import datetime

from ..extensions import db
from ..models import JudgeRun, Submission
from ..timeutil import utcnow
from ..languages import VERDICT_TO_STATUS
from .github_client import GitHubClient, GitHubError, read_result_from_zip

_STARTED = False
_LOCK = threading.Lock()


def _client(app):
    return GitHubClient(app.config["GITHUB_TOKEN"])


def _bind_runs(app, client):
    pending = Submission.query.filter(
        Submission.github_run_id == "",
        Submission.status.in_(["pending", "judging"]),
    ).order_by(Submission.created_at.asc()).all()
    if not pending:
        return
    runs = client.list_runs(app.config["QWOI_REPO"])
    for sub in pending:
        # QWOI sets run-name to "... - sub <submission_id> (#<run_number>)".
        # external_id is an unguessable UUID, so matching its complete marker is
        # concurrency-safe; never associate a submission with a merely recent run.
        marker = "sub " + sub.external_id + " ("
        candidates = [
            run for run in runs
            if marker in str(run.get("display_title") or "")
            and run.get("event") == "repository_dispatch"
        ]
        if not candidates:
            continue
        run = max(candidates, key=lambda item: int(item.get("run_number") or 0))
        sub.github_run_id = str(run.get("id") or "")
        sub.status = "pending" if run.get("status") in ("queued", "waiting", "requested") else "judging"
        record = JudgeRun.query.filter_by(submission_id=sub.id).first()
        if record is None:
            record = JudgeRun(submission_id=sub.id)
            db.session.add(record)
        record.github_run_id = sub.github_run_id
        record.run_number = int(run.get("run_number") or 0)
        record.run_name = str(run.get("display_title") or "")[:255]
        record.state = str(run.get("status") or "unknown")
        db.session.commit()


def _fail_submission(sub, message):
    sub.status = "system_error"
    sub.verdict = "IE"
    sub.error_message = str(message)[:500]
    sub.result_json = json.dumps({
        "verdict": "IE", "score": 0, "total_score": 0,
        "tests": [], "subtasks": [], "compile_msg": sub.error_message,
    }, ensure_ascii=False)
    sub.judged_at = utcnow()
    record = JudgeRun.query.filter_by(submission_id=sub.id).first()
    if record:
        record.state = "failed"
    db.session.commit()


def _load_result(app, client, sub):
    run = client.get_run(app.config["QWOI_REPO"], sub.github_run_id)
    state = run.get("status")
    record = JudgeRun.query.filter_by(submission_id=sub.id).first()
    if record:
        record.state = str(state or "unknown")
        record.run_number = int(run.get("run_number") or record.run_number or 0)
        record.run_name = str(run.get("display_title") or record.run_name or "")[:255]
    if state in ("queued", "waiting", "requested", "pending"):
        sub.status = "pending"
        db.session.commit()
        return
    if state == "in_progress":
        sub.status = "judging"
        db.session.commit()
        return
    if state != "completed":
        db.session.commit()
        return

    if run.get("conclusion") != "success":
        _fail_submission(sub, "评测工作流失败: " + str(run.get("conclusion") or "unknown"))
        return

    artifacts = client.list_artifacts(app.config["QWOI_REPO"], sub.github_run_id)
    problem = db.session.get(__import__("server.models", fromlist=["Problem"]).Problem, sub.problem_id)
    expected_prefix = "result-u" + str(sub.user_id) + "-" + (problem.task_key if problem else "") + "-"
    artifact = next((
        item for item in artifacts
        if item.get("name", "").startswith(expected_prefix) and not item.get("expired")
    ), None)
    if artifact is None:
        _fail_submission(sub, "评测完成但未找到本次提交的结果 artifact")
        return

    try:
        payload = json.loads(read_result_from_zip(client.download_artifact(
            app.config["QWOI_REPO"], artifact["id"]
        )))
        if not isinstance(payload, dict):
            raise ValueError("result.json 顶层必须是对象")
        verdict = str(payload.get("verdict") or "IE").upper()
        if verdict not in VERDICT_TO_STATUS:
            verdict = "IE"
        score = float(payload.get("score") or 0)
        if not math.isfinite(score) or score < 0:
            raise ValueError("result.json score 无效")
        sub.verdict = verdict
        sub.status = VERDICT_TO_STATUS[verdict]
        sub.score = score
        sub.time_used = max(0, int(payload.get("max_time_ms") or 0))
        sub.memory_used = max(0, int(round((payload.get("max_mem_kb") or 0) / 1024.0)))
        sub.compile_msg = str(payload.get("compile_msg") or "")[:20000]
        sub.result_json = json.dumps(payload, ensure_ascii=False)
        sub.error_message = "" if verdict != "IE" else str(payload.get("compile_msg") or "评测器返回 IE")[:500]
        sub.judged_at = utcnow()
        if record:
            record.state = "completed"
            record.artifact_name = str(artifact.get("name") or "")[:255]
        db.session.commit()
    except (ValueError, TypeError, KeyError, json.JSONDecodeError, GitHubError) as exc:
        db.session.rollback()
        _fail_submission(sub, "评测结果无效或无法读取: " + str(exc))


def tick(app):
    if not app.config.get("GITHUB_TOKEN"):
        return
    client = _client(app)
    _bind_runs(app, client)
    active = Submission.query.filter(
        Submission.github_run_id != "",
        Submission.status.in_(["pending", "judging"]),
    ).all()
    for sub in active:
        try:
            _load_result(app, client, sub)
        except GitHubError as exc:
            if exc.status != 404:
                app.logger.warning("judge poll failed for submission %s: %s", sub.id, exc.message)
        except Exception:
            db.session.rollback()
            app.logger.warning("judge poll error for submission %s\n%s", sub.id, traceback.format_exc())

    timeout = int(app.config.get("JUDGE_TIMEOUT_SECONDS", 900))
    now = utcnow()
    for sub in Submission.query.filter(Submission.status.in_(["pending", "judging"])).all():
        if sub.created_at and (now - sub.created_at).total_seconds() > timeout:
            _fail_submission(sub, "评测超时或未能关联到 Actions run")


def _loop(app):
    interval = app.config.get("JUDGE_POLL_INTERVAL", 5)
    while True:
        try:
            with app.app_context():
                tick(app)
        except Exception:
            app.logger.warning("judge worker loop error\n%s", traceback.format_exc())
        time.sleep(interval)


def start_worker(app):
    global _STARTED
    with _LOCK:
        if _STARTED:
            return
        _STARTED = True
    thread = threading.Thread(target=_loop, args=(app,), daemon=True, name="qwoj-judge-worker")
    thread.start()
