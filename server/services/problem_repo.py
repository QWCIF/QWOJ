import re
import zlib

import yaml
from flask import current_app

from ..extensions import db
from ..models import Problem, Submission
from ..utils import utcnow
from ..languages import (
    ALL_FRONTEND_LANGUAGES,
    LANG_DIR_TO_FRONTEND,
)
from .github_client import GitHubClient, GitHubError


def _stable_id(task_key):
    base = zlib.crc32(task_key.encode("utf-8")) & 0x7FFFFFFF
    if base == 0:
        base = 1
    while True:
        existing = db.session.get(Problem, base)
        if existing is None or existing.task_key == task_key:
            return base
        base += 1


def _section(md, names):
    for name in names:
        pattern = r"(?m)^#{1,6}\s*" + re.escape(name) + r"\s*\n(.*?)(?=^#{1,6}\s|\Z)"
        match = re.search(pattern, md, re.S)
        if match:
            return match.group(1).strip()
    return ""


def parse_statement(md):
    if not md:
        return "", "", "", []
    samples = []
    for block in re.finditer(r"```[a-zA-Z0-9_-]*\s*\n(.*?)```", md, re.S):
        samples.append(block.group(1).strip())
    paired = []
    for i in range(0, len(samples) - 1, 2):
        paired.append({"input": samples[i], "output": samples[i + 1]})
    return (
        md,
        _section(md, ["输入格式", "输入"]),
        _section(md, ["输出格式", "输出"]),
        paired,
    )


def _pick_limit(limits, key, fallback):
    if not isinstance(limits, dict):
        return fallback
    for lang in ("cpp", "cpp14", "c", "java", "py"):
        value = limits.get(lang)
        if isinstance(value, dict) and value.get(key):
            return value[key]
    return fallback


def _upsert_task(task_key, paths, languages, meta, statement, test_count):
    problem = Problem.query.filter_by(task_key=task_key).first()
    if problem is None:
        problem = Problem(id=_stable_id(task_key), task_key=task_key)
        db.session.add(problem)

    limits = meta.get("limits") or {}
    problem.title = str(meta.get("title") or task_key)
    problem.difficulty = str(meta.get("difficulty") or "entry")
    problem.set_json("tags_json", meta.get("tags") or [])
    problem.time_limit = int(meta.get("tle_ms") or _pick_limit(limits, "tle_ms", 1000))
    problem.memory_limit = int(meta.get("ml_mb") or _pick_limit(limits, "ml_mb", 256))
    problem.points = int(meta.get("points") or 100)
    description, input_format, output_format, samples = parse_statement(statement)
    problem.description = description
    problem.input_format = input_format
    problem.output_format = output_format
    problem.set_json("samples_json", samples)
    problem.hint = str(meta.get("hint") or "")
    problem.source = str(meta.get("source") or "")
    problem.set_json("languages_json", languages)
    problem.repo_path = paths[0]
    problem.judge_mode = str(meta.get("judge_mode") or ("ioi" if meta.get("subtasks") else "oi"))
    problem.set_json("subtasks_json", meta.get("subtasks") or [])
    problem.set_json("meta_json", meta)
    problem.synced_at = utcnow()
    problem.test_count = test_count if hasattr(problem, "test_count") else None
    return problem


def sync_problems():
    cfg = current_app.config
    token = cfg.get("GITHUB_TOKEN")
    if not token:
        raise GitHubError("服务端未配置 QWOJ_GITHUB_TOKEN", 0)
    repo = cfg["PROBLEMS_REPO"]
    ref = cfg["PROBLEMS_REF"]
    client = GitHubClient(token)

    root = client.contents(repo, "", ref)
    if not isinstance(root, list):
        raise GitHubError("题库根目录读取失败", 500)

    tasks = {}
    for entry in root:
        if entry.get("type") != "dir":
            continue
        name = entry.get("name", "")
        if not name or name.startswith("."):
            continue
        if name in LANG_DIR_TO_FRONTEND:
            children = client.contents(repo, name, ref)
            if not isinstance(children, list):
                continue
            for child in children:
                if child.get("type") != "dir":
                    continue
                item = tasks.setdefault(child["name"], {"paths": [], "languages": []})
                item["paths"].append(name + "/" + child["name"])
                item["languages"].append(LANG_DIR_TO_FRONTEND[name])
        else:
            children = client.contents(repo, name, ref)
            if not isinstance(children, list):
                continue
            names = {c.get("name") for c in children}
            if "meta.yml" in names or "tests" in names:
                item = tasks.setdefault(name, {"paths": [], "languages": []})
                item["paths"].append(name)
                item["shared"] = True

    synced = 0
    for task_key, item in tasks.items():
        paths = item["paths"]
        meta = {}
        statement = ""
        test_count = 0
        base_path = paths[0]
        try:
            meta = yaml.safe_load(client.file_text(repo, base_path + "/meta.yml", ref)) or {}
        except GitHubError:
            meta = {}
        for candidate in (base_path + "/" + task_key + ".md", base_path + "/README.md"):
            try:
                statement = client.file_text(repo, candidate, ref)
                break
            except GitHubError:
                continue
        try:
            test_files = client.contents(repo, base_path + "/tests", ref)
            if isinstance(test_files, list):
                test_count = len([f for f in test_files if str(f.get("name", "")).endswith(".in")])
        except GitHubError:
            test_count = 0

        languages = ALL_FRONTEND_LANGUAGES if item.get("shared") else sorted(set(item["languages"]))
        _upsert_task(task_key, paths, languages, meta, statement, test_count)
        synced += 1

    db.session.commit()
    return {"synced": synced, "tasks": sorted(tasks.keys())}


def problem_stats(problem_id, user_id=None):
    base = Submission.query.filter_by(problem_id=problem_id)
    submitted = base.count()
    accepted = base.filter_by(status="accepted").with_entities(Submission.user_id).distinct().count()
    my_status = "none"
    if user_id:
        mine = base.filter_by(user_id=user_id)
        if mine.filter_by(status="accepted").count():
            my_status = "accepted"
        elif mine.count():
            my_status = "attempted"
    return submitted, accepted, my_status
