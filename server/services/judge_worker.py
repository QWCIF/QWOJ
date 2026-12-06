import json
import threading
import time
import traceback
from datetime import datetime

from flask import current_app

from ..extensions import db
from ..models import Submission
from ..utils import utcnow
from ..languages import VERDICT_TO_STATUS, TERMINAL_STATUSES
from .github_client import GitHubClient, GitHubError, read_result_from_zip

_STARTED = False
_LOCK = threading.Lock()


def _client(app):
    return GitHubClient(app.config["GITHUB_TOKEN"])


def _bind_runs(app, client):
    pending = Submission.query.filter(
        Submission.github_run_id == "",
        Submission.status.in_(["pending", "judging"]),
    ).all()
    if not pending:
        return
    runs = client.list_runs(app.config["QWOI_REPO"])
    for sub in pending:
        marker = "sub " + sub.external_id
        for run in runs:
            title = run.get("display_title") or ""
            if marker in title:
                sub.github_run_id = str(run.get("id"))
                sub.status = "judging" if run.get("status") != "queued" else "pending"
                db.session.commit()
                break


def _load_result(app, client, sub):
    run = client.get_run(app.config["QWOI_REPO"], sub.github_run_id)
    state = run.get("status")
    if state in ("queued", "waiting", "requested", "pending"):
        sub.status = "pending"
        db.session.commit()
        return
    if state == "in_progress":
        sub.status = "judging"
        db.session.commit()
        return
    if state != "completed":
        return

    if run.get("conclusion") != "success":
        sub.status = "system_error"
        sub.error_message = "评测工作流失败: " + str(run.get("conclusion"))
        sub.judged_at = utcnow()
        db.session.commit()
        return

    artifacts = client.list_artifacts(app.config["QWOI_REPO"], sub.github_run_id)
    artifact = next((a for a in artifacts if str(a.get("name", "")).startswith("result-")), None)
    if artifact is None:
        sub.status = "system_error"
        sub.error_message = "评测完成但没有结果文件"
        sub.judged_at = utcnow()
        db.session.commit()
        return

    raw = client.download_artifact(app.config["QWOI_REPO"], artifact["id"])
    payload = json.loads(read_result_from_zip(raw))
    verdict = str(payload.get("verdict") or "IE")
    sub.verdict = verdict
    sub.status = VERDICT_TO_STATUS.get(verdict, "system_error")
    sub.score = float(payload.get("score") or 0)
    sub.time_used = int(payload.get("max_time_ms") or 0)
    sub.memory_used = int(round((payload.get("max_mem_kb") or 0) / 1024.0))
    sub.compile_msg = str(payload.get("compile_msg") or "")
    sub.result_json = json.dumps(payload, ensure_ascii=False)
    sub.judged_at = utcnow()
    db.session.commit()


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
            if exc.status == 404:
                continue
            app.logger.warning("judge poll failed for %s: %s", sub.id, exc.message)
        except Exception:
            app.logger.warning("judge poll error for %s\n%s", sub.id, traceback.format_exc())

    timeout = app.config.get("JUDGE_TIMEOUT_SECONDS", 900)
    now = datetime.utcnow()
    for sub in Submission.query.filter(Submission.status.in_(["pending", "judging"])).all():
        if sub.created_at and (now - sub.created_at).total_seconds() > timeout:
            sub.status = "system_error"
            sub.error_message = "评测超时"
            sub.judged_at = utcnow()
            db.session.commit()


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
