"""从 qwoi-problems 同步题库。

支持两种数据源：
1. 本地克隆目录（``QWOJ_PROBLEMS_DIR``），适合开发和离线现场；
2. GitHub Contents API（需要 ``QWOJ_GITHUB_TOKEN``，仅服务端持有）。

``tests/``、``*.in``、``*.ans`` 永远不会被读取，也不会通过任何接口返回。
"""


import json
import os
from pathlib import Path

import yaml

from ..models import Problem, Submission, SyncState, iso, utcnow
from .github import GitHubClient, GitHubError
from .statement import parse_statement

# QWOJ 编辑器当前只开放这两门语言
SUPPORTED_LANGUAGES = ("cpp14", "python3")
LANG_DIR_MAP = {
    "cpp": "cpp14",
    "cpp14": "cpp14",
    "py": "python3",
    "python": "python3",
}


class LocalSource:
    def __init__(self, root: str):
        self.root = Path(root)
        if not self.root.is_dir():
            raise ValueError(f"题库目录不存在: {root}")

    def describe(self) -> str:
        return str(self.root)

    def list_dir(self, rel: str) -> list[dict]:
        target = self.root / rel if rel else self.root
        if not target.is_dir():
            return []
        entries = []
        for entry in sorted(os.scandir(target), key=lambda item: item.name):
            entries.append(
                {"name": entry.name, "type": "dir" if entry.is_dir() else "file"}
            )
        return entries

    def read_text(self, rel: str) -> str:
        target = self.root / rel
        return target.read_text(encoding="utf-8", errors="replace")


class GitHubSource:
    def __init__(self, client: GitHubClient, repo: str, ref: str):
        self.client = client
        self.repo = repo
        self.ref = ref

    def describe(self) -> str:
        return f"github:{self.repo}@{self.ref}"

    def list_dir(self, rel: str) -> list[dict]:
        data = self.client.contents(self.repo, rel, self.ref)
        if not isinstance(data, list):
            return []
        return [
            {"name": item.get("name", ""), "type": "dir" if item.get("type") == "dir" else "file"}
            for item in data
        ]

    def read_text(self, rel: str) -> str:
        return self.client.file_text(self.repo, rel, self.ref)


def build_source(settings, client: GitHubClient | None = None):
    if settings.problems_dir:
        return LocalSource(settings.problems_dir)
    if not settings.github_token:
        raise ValueError("未配置 QWOJ_PROBLEMS_DIR，也没有 QWOJ_GITHUB_TOKEN，无法同步题库")
    return GitHubSource(
        client or GitHubClient(settings.github_token, settings.github_api),
        settings.problems_repo,
        settings.problems_ref,
    )


def _discover(source) -> dict[str, dict]:
    """扫描题库根目录，返回 task_key -> {paths, languages}。"""
    tasks: dict[str, dict] = {}
    for entry in source.list_dir(""):
        name = entry["name"]
        if entry["type"] != "dir" or not name or name.startswith("."):
            continue
        if name in LANG_DIR_MAP:
            language = LANG_DIR_MAP[name]
            if language not in SUPPORTED_LANGUAGES:
                continue
            for child in source.list_dir(name):
                if child["type"] != "dir" or child["name"].startswith("."):
                    continue
                item = tasks.setdefault(child["name"], {"paths": [], "languages": set()})
                item["paths"].append(f"{name}/{child['name']}")
                item["languages"].add(language)
            continue

        children = source.list_dir(name)
        names = {child["name"] for child in children}
        looks_like_problem = (
            "meta.yml" in names
            or "tests" in names
            or any(item.endswith(".md") for item in names)
        )
        if looks_like_problem:
            item = tasks.setdefault(name, {"paths": [], "languages": set()})
            item["paths"].insert(0, name)
    return tasks


def _read_meta(source, paths: list[str]) -> dict:
    for path in paths:
        try:
            text = source.read_text(f"{path}/meta.yml")
        except (FileNotFoundError, GitHubError):
            continue
        try:
            data = yaml.safe_load(text) or {}
        except yaml.YAMLError:
            continue
        if isinstance(data, dict):
            return data
    return {}


def _read_statement(source, task_key: str, paths: list[str]) -> str:
    candidates = []
    for path in paths:
        candidates.extend(
            [
                f"{path}/{task_key}.md",
                f"{path}/statement.md",
                f"{path}/README.md",
            ]
        )
    for candidate in candidates:
        try:
            text = source.read_text(candidate)
        except (FileNotFoundError, GitHubError):
            continue
        if text.strip():
            return text
    return ""


def _pick_limit(meta: dict, key: str, default: int) -> int:
    limits = meta.get("limits")
    if isinstance(limits, dict):
        for lang in ("cpp14", "cpp", "py", "python3"):
            entry = limits.get(lang)
            if isinstance(entry, dict) and entry.get(key) is not None:
                try:
                    return int(entry[key])
                except (TypeError, ValueError):
                    pass
    value = meta.get(key)
    if isinstance(value, dict):
        for lang in ("cpp14", "cpp", "py"):
            if value.get(lang) is not None:
                try:
                    return int(value[lang])
                except (TypeError, ValueError):
                    pass
    elif value is not None:
        try:
            return int(value)
        except (TypeError, ValueError):
            pass
    return default


DIFFICULTY_ALIASES = {
    "entry": "entry",
    "popularize": "popularize",
    "improve": "improve",
    "provincial": "provincial",
    "noi": "noi",
    "入门": "entry",
    "普及": "popularize",
    "提高": "improve",
    "省选": "provincial",
}


def _resolve_languages(item: dict, meta: dict) -> list[str]:
    languages = [lang for lang in item["languages"] if lang in SUPPORTED_LANGUAGES]
    if not languages:
        # 共用题默认两门都支持
        languages = list(SUPPORTED_LANGUAGES)
    raw = meta.get("languages")
    if isinstance(raw, list) and raw:
        wanted = {str(value).strip() for value in raw}
        filtered = [lang for lang in languages if lang in wanted]
        if filtered:
            languages = filtered
    return sorted(set(languages))


def sync_problems(db, settings, client: GitHubClient | None = None) -> dict:
    """执行一次同步，返回统计。调用方负责处理异常并 commit。"""
    source = build_source(settings, client)
    tasks = _discover(source)
    now = utcnow()

    created = updated = 0
    synced_tasks: list[str] = []

    for task_key, item in sorted(tasks.items()):
        paths = item["paths"]
        if not paths:
            continue
        meta = _read_meta(source, paths)
        statement = _read_statement(source, task_key, paths)
        parsed = parse_statement(statement, meta)
        languages = _resolve_languages(item, meta)
        if not languages:
            continue

        title = str(meta.get("title") or parsed["title"] or task_key).strip()
        difficulty = DIFFICULTY_ALIASES.get(
            str(meta.get("difficulty") or "").strip().lower(), "entry"
        )
        checker = str(meta.get("checker") or meta.get("spj") or "").strip()
        judge_mode = str(meta.get("judge_mode") or "").strip().lower()
        if judge_mode not in {"oi", "ioi", "acm"}:
            judge_mode = "ioi" if meta.get("subtasks") else "oi"
        try:
            points = int(meta.get("points") or 100)
        except (TypeError, ValueError):
            points = 100
        tags = meta.get("tags")
        if not isinstance(tags, list):
            tags = []

        problem = db.query(Problem).filter(Problem.task_key == task_key).one_or_none()
        if problem is None:
            problem = Problem(task_key=task_key)
            db.add(problem)
            created += 1
        else:
            updated += 1

        problem.title = title[:200]
        problem.difficulty = difficulty
        problem.set_tags([str(tag) for tag in tags][:12])
        problem.time_limit = _pick_limit(meta, "tle_ms", 1000)
        problem.memory_limit = _pick_limit(meta, "ml_mb", 256)
        problem.points = points
        problem.description = parsed["description"]
        problem.input_format = parsed["input_format"]
        problem.output_format = parsed["output_format"]
        problem.set_samples(parsed["samples"])
        problem.hint = parsed["hint"] or str(meta.get("hint") or "")
        problem.source = str(meta.get("source") or "")
        problem.set_languages(languages)
        problem.repo_path = paths[0][:255]
        problem.judge_mode = judge_mode
        problem.checker = checker[:255]
        problem.synced_at = now
        synced_tasks.append(task_key)

    # 清理题库里已经删除、且从未被提交引用的题目
    removed = kept = 0
    for problem in db.query(Problem).all():
        if problem.task_key in tasks:
            continue
        referenced = (
            db.query(Submission.id).filter(Submission.problem_id == problem.id).first()
        )
        if referenced:
            kept += 1
            continue
        db.delete(problem)
        removed += 1

    state = db.get(SyncState, 1)
    if state is None:
        state = SyncState(id=1)
        db.add(state)
    state.source = source.describe()[:200]
    state.synced_at = now
    stats = {
        "created": created,
        "updated": updated,
        "removed": removed,
        "kept": kept,
        "total": len(synced_tasks),
        "tasks": synced_tasks,
    }
    state.stats_json = json.dumps(stats, ensure_ascii=False)
    db.commit()

    return {
        "created": created,
        "updated": updated,
        "removed": removed,
        "kept": kept,
        "total": len(synced_tasks),
        "syncedAt": iso(now),
        "tasks": synced_tasks,
    }
