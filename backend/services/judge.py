"""评测调度：把提交送到 QWOI（GitHub Actions 或本机），再把结果落库。"""


import base64
import json
import math
import os
import shutil
import subprocess
import sys
import tempfile
import traceback
from datetime import timedelta

from sqlalchemy import select

from ..models import Problem, Submission, utcnow
from .github import GitHubClient, GitHubError, read_result_from_zip

TERMINAL_STATUSES = {
    "accepted",
    "wrong_answer",
    "time_limit_exceeded",
    "memory_limit_exceeded",
    "runtime_error",
    "compile_error",
    "system_error",
}

VERDICT_TO_STATUS = {
    "AC": "accepted",
    "WA": "wrong_answer",
    "TLE": "time_limit_exceeded",
    "MLE": "memory_limit_exceeded",
    "RE": "runtime_error",
    "CE": "compile_error",
    "IE": "system_error",
}

LANG_TO_QWOI = {"cpp14": "cpp14", "python3": "py"}
LANG_EXT = {"cpp14": ".cpp", "python3": ".py"}


class JudgeError(Exception):
    pass


def synthetic_result(message: str) -> dict:
    return {
        "verdict": "IE",
        "score": 0,
        "total_score": 0,
        "tests": [],
        "subtasks": [],
        "compile_msg": message,
        "message": message,
    }


def fail_submission(db, submission: Submission, message: str) -> None:
    submission.status = "system_error"
    submission.verdict = "IE"
    submission.error_message = str(message)[:500]
    submission.result_json = json.dumps(synthetic_result(str(message)[:500]), ensure_ascii=False)
    submission.judged_at = utcnow()
    db.commit()


def apply_result(db, submission: Submission, payload: dict) -> None:
    verdict = str(payload.get("verdict") or "IE").upper()
    if verdict not in VERDICT_TO_STATUS:
        verdict = "IE"
    try:
        score = float(payload.get("score") or 0)
    except (TypeError, ValueError):
        score = 0.0
    if not math.isfinite(score) or score < 0:
        score = 0.0
    try:
        total = float(payload.get("total_score") or 0)
    except (TypeError, ValueError):
        total = 0.0
    if not math.isfinite(total) or total < 0:
        total = 0.0
    try:
        max_time = int(payload.get("max_time_ms") or 0)
    except (TypeError, ValueError):
        max_time = 0
    try:
        max_mem_kb = int(payload.get("max_mem_kb") or 0)
    except (TypeError, ValueError):
        max_mem_kb = 0

    submission.verdict = verdict
    submission.status = VERDICT_TO_STATUS[verdict]
    submission.score = round(score, 2)
    submission.total_score = round(total, 2)
    submission.time_used = max(0, max_time)
    submission.memory_used = max(0, round(max_mem_kb / 1024.0))
    submission.compile_msg = str(payload.get("compile_msg") or "")[:20000]
    submission.result_json = json.dumps(payload, ensure_ascii=False)
    submission.error_message = (
        "" if verdict != "IE" else str(payload.get("compile_msg") or "评测器返回 IE")[:500]
    )
    submission.judged_at = utcnow()
    db.commit()


class LocalRunner:
    """在本机直接调用 qwoi/scripts/run_tests.py（Linux 开发/部署用）。"""

    def __init__(self, settings):
        self.settings = settings

    def _paths(self):
        qwoi_dir = self.settings.qwoi_dir
        if not qwoi_dir:
            raise JudgeError("本地评测模式未配置 QWOJ_QWOI_DIR")
        script = os.path.join(qwoi_dir, "scripts", "run_tests.py")
        if not os.path.isfile(script):
            raise JudgeError(f"找不到评测脚本: {script}")
        problems_dir = self.settings.problems_dir or os.path.join(qwoi_dir, "problems")
        if not os.path.isdir(problems_dir):
            raise JudgeError(f"找不到题库目录: {problems_dir}")
        return script, problems_dir

    def run(self, submission: Submission, problem: Problem) -> dict:
        script, problems_dir = self._paths()
        qwoi_lang = LANG_TO_QWOI.get(submission.language)
        if not qwoi_lang:
            raise JudgeError(f"不支持的语言: {submission.language}")

        workdir = tempfile.mkdtemp(prefix="qwoj-submit-")
        try:
            source_path = os.path.join(workdir, "main" + LANG_EXT.get(submission.language, ".txt"))
            with open(source_path, "w", encoding="utf-8") as handle:
                handle.write(submission.code)
            result_path = os.path.join(workdir, "result.json")

            command = [
                sys.executable,
                script,
                "--lang",
                qwoi_lang,
                "--task",
                problem.task_key,
                "--player",
                f"u{submission.user_id}",
                "--source",
                source_path,
                "--out",
                result_path,
                "--problems",
                problems_dir,
            ]
            try:
                completed = subprocess.run(
                    command,
                    capture_output=True,
                    timeout=self.settings.judge_timeout,
                    cwd=workdir,
                )
            except subprocess.TimeoutExpired as exc:
                raise JudgeError(
                    f"本地评测超时（>{self.settings.judge_timeout}s）"
                ) from exc
            except OSError as exc:
                raise JudgeError(f"无法启动评测进程: {exc}") from exc

            if not os.path.isfile(result_path):
                stderr = (completed.stderr or b"").decode("utf-8", "replace")[-800:]
                stdout = (completed.stdout or b"").decode("utf-8", "replace")[-800:]
                raise JudgeError(
                    "评测器没有生成 result.json；"
                    f"stdout={stdout or '(空)'} stderr={stderr or '(空)'}"
                )
            try:
                with open(result_path, encoding="utf-8") as handle:
                    payload = json.load(handle)
            except (OSError, ValueError) as exc:
                raise JudgeError(f"result.json 无法解析: {exc}") from exc
            if not isinstance(payload, dict):
                raise JudgeError("result.json 顶层不是对象")
            return payload
        finally:
            shutil.rmtree(workdir, ignore_errors=True)


class JudgeEngine:
    """提交分发 + 轮询。Worker 线程每隔 ``poll_interval`` 调一次 ``tick()``。"""

    def __init__(self, settings, database, client: GitHubClient | None = None):
        self.settings = settings
        self.db = database
        self.client = client or (
            GitHubClient(settings.github_token, settings.github_api)
            if settings.github_token
            else None
        )
        self.local = LocalRunner(settings)

    # ---------- 提交时 ----------
    def dispatch(self, submission: Submission, problem: Problem) -> None:
        if self.settings.judge_mode == "local":
            return  # 交给 tick() 同步执行
        if self.client is None:
            raise JudgeError("服务端未配置 QWOJ_GITHUB_TOKEN，无法触发评测")
        payload = {
            "event_type": "judge",
            "client_payload": {
                "lang": submission.qwoi_lang,
                "task": problem.task_key,
                "player": f"u{submission.user_id}",
                "source_content": base64.b64encode(
                    submission.code.encode("utf-8")
                ).decode("ascii"),
                "submission_id": submission.external_id,
                "problem_repo": self.settings.problems_repo,
                "problem_ref": self.settings.problems_ref,
            },
        }
        try:
            self.client.dispatch(self.settings.qwoi_repo, payload["client_payload"])
        except GitHubError as exc:
            raise JudgeError(f"触发 GitHub Actions 失败: {exc.message}") from exc

    # ---------- worker 调用 ----------
    def tick(self) -> None:
        session = self.db.session()
        try:
            self._expire(session)
            if self.settings.judge_mode == "local":
                self._process_local(session)
            else:
                self._poll_github(session)
        except Exception:  # pragma: no cover - 防御 worker 线程退出
            session.rollback()
            import logging

            logging.getLogger("qwoj.judge").warning(
                "judge tick failed\n%s", traceback.format_exc()
            )
        finally:
            session.close()

    # ---------- 本地评测 ----------
    def _process_local(self, session, max_batch: int = 8) -> None:
        for _ in range(max_batch):
            if not self._process_one_local(session):
                break

    def _process_one_local(self, session) -> bool:
        submission = (
            session.execute(
                select(Submission)
                .where(Submission.status == "pending", Submission.run_ref == "")
                .order_by(Submission.id.asc())
                .limit(1)
            )
            .scalars()
            .first()
        )
        if submission is None:
            return False
        problem = session.get(Problem, submission.problem_id)
        if problem is None:
            fail_submission(session, submission, "题目已被删除")
            return True

        submission.status = "judging"
        submission.run_ref = "local"
        session.commit()

        try:
            payload = self.local.run(submission, problem)
        except JudgeError as exc:
            fail_submission(session, submission, str(exc))
            return True
        except Exception as exc:  # pragma: no cover
            fail_submission(session, submission, f"本地评测异常: {exc}")
            return True
        apply_result(session, submission, payload)
        return True

    # ---------- GitHub Actions ----------
    def _poll_github(self, session) -> None:
        if self.client is None:
            self._expire(session)
            return

        unbound = (
            session.execute(
                select(Submission).where(
                    Submission.status == "pending", Submission.run_ref == ""
                )
            )
            .scalars()
            .all()
        )
        active = (
            session.execute(
                select(Submission).where(
                    Submission.status.in_(["pending", "judging"]),
                    Submission.run_ref != "",
                )
            )
            .scalars()
            .all()
        )
        if not unbound and not active:
            return

        # 一次 tick 只拉一次 run 列表，避免每个提交都打一次 API（Actions 限流）
        try:
            runs = self.client.list_dispatch_runs(
                self.settings.qwoi_repo, per_page=100, max_pages=2
            )
        except GitHubError:
            runs = []
        by_id = {str(run.get("id")): run for run in runs}

        for submission in unbound:
            marker = f"sub {submission.external_id} ("
            candidates = [
                run
                for run in runs
                if marker in str(run.get("display_title") or "")
            ]
            if not candidates:
                continue
            run = max(candidates, key=lambda item: int(item.get("run_number") or 0))
            submission.run_ref = str(run.get("id") or "")
            submission.status = (
                "pending"
                if str(run.get("status")) in {"queued", "waiting", "requested", "pending"}
                else "judging"
            )
            session.commit()
            by_id[submission.run_ref] = run

        active = (
            session.execute(
                select(Submission).where(
                    Submission.status.in_(["pending", "judging"]),
                    Submission.run_ref != "",
                )
            )
            .scalars()
            .all()
        )
        for submission in active:
            problem = session.get(Problem, submission.problem_id)
            try:
                run = by_id.get(submission.run_ref)
                if run is None:
                    run = self.client.get_run(self.settings.qwoi_repo, submission.run_ref)
                self._poll_one(session, submission, problem, run)
            except GitHubError as exc:
                if exc.status == 404:
                    fail_submission(session, submission, f"Actions run 不存在: {exc.message}")
                else:
                    session.rollback()
            except Exception as exc:  # pragma: no cover
                session.rollback()
                fail_submission(session, submission, f"读取评测结果失败: {exc}")

    def _poll_one(self, session, submission: Submission, problem: Problem | None, run: dict) -> None:
        state = str(run.get("status") or "")
        if state in {"queued", "waiting", "requested", "pending"}:
            submission.status = "pending"
            session.commit()
            return
        if state == "in_progress":
            submission.status = "judging"
            session.commit()
            return
        if state != "completed":
            session.commit()
            return

        if run.get("conclusion") != "success":
            fail_submission(
                session,
                submission,
                f"评测工作流失败: {run.get('conclusion') or 'unknown'}",
            )
            return

        artifacts = self.client.list_artifacts(self.settings.qwoi_repo, submission.run_ref)
        prefix = f"result-u{submission.user_id}-{problem.task_key if problem else ''}-"
        artifact = next(
            (
                item
                for item in artifacts
                if str(item.get("name", "")).startswith(prefix) and not item.get("expired")
            ),
            None,
        )
        if artifact is None:
            fail_submission(session, submission, "评测完成但未找到本次提交的 result artifact")
            return

        raw = self.client.download_artifact(self.settings.qwoi_repo, artifact["id"])
        payload = read_result_from_zip(raw)
        apply_result(session, submission, payload)

    # ---------- 超时 ----------
    def _expire(self, session) -> None:
        cutoff = utcnow() - timedelta(seconds=self.settings.judge_timeout)
        stale = (
            session.execute(
                select(Submission).where(
                    Submission.status.in_(["pending", "judging"]),
                    Submission.created_at < cutoff,
                )
            )
            .scalars()
            .all()
        )
        for submission in stale:
            fail_submission(session, submission, "评测超时，未能获得结果")
