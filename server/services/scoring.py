import math

from ..extensions import db
from ..timeutil import iso, utcnow
from ..models import Contest, ContestParticipant, ContestProblem, Problem, Submission, User
from ..languages import TERMINAL_STATUSES


def _before_freeze(contest, now):
    """Freeze standings only during the contest; reveal them after it ends."""
    return bool(
        contest.freeze_at
        and contest.freeze_at <= now
        and now < contest.end_time
    )


def _valid_submission(sub, contest, user_ids, problem_ids, now, frozen):
    if sub.status not in TERMINAL_STATUSES:
        return False
    if sub.user_id not in user_ids or sub.problem_id not in problem_ids:
        return False
    if sub.created_at is None or sub.created_at < contest.start_time or sub.created_at > contest.end_time:
        return False
    if frozen and sub.created_at >= contest.freeze_at:
        return False
    return True


def _best_per_problem(submissions, user_ids, problem_ids, contest=None, now=None, frozen=False):
    best = {}
    attempts = {}
    for sub in submissions:
        if sub.status not in TERMINAL_STATUSES:
            continue
        if contest is not None and not _valid_submission(
            sub, contest, user_ids, problem_ids, now or utcnow(), frozen
        ):
            continue
        if sub.user_id not in user_ids or sub.problem_id not in problem_ids:
            continue
        key = (sub.user_id, sub.problem_id)
        attempts[key] = attempts.get(key, 0) + 1
        current = best.get(key)
        score = float(sub.score or 0)
        current_score = float(current.score or 0) if current else -math.inf
        if current is None or score > current_score or (
            score == current_score
            and (sub.created_at or now or utcnow()) < (current.created_at or now or utcnow())
        ):
            best[key] = sub
    return best, attempts


def contest_rank(contest_id, now=None):
    contest = db.session.get(Contest, contest_id)
    if contest is None:
        return None
    now = now or utcnow()
    frozen = _before_freeze(contest, now)
    links = (
        ContestProblem.query.filter_by(contest_id=contest_id)
        .order_by(ContestProblem.ordinal.asc(), ContestProblem.id.asc())
        .all()
    )
    problems = [db.session.get(Problem, link.problem_id) for link in links]
    problems = [p for p in problems if p is not None]
    problem_ids = {p.id for p in problems}

    registrations = ContestParticipant.query.filter_by(contest_id=contest_id).all()
    # Empty registration list is intentionally an open contest, matching submission validation.
    user_ids = {r.user_id for r in registrations}
    if not user_ids:
        user_ids = {
            row[0]
            for row in db.session.query(Submission.user_id)
            .filter(Submission.contest_id == contest_id)
            .distinct()
            .all()
        }
    submissions = Submission.query.filter_by(contest_id=contest_id).all()
    best, attempts = _best_per_problem(
        submissions, user_ids, problem_ids, contest=contest, now=now, frozen=frozen
    )

    rows = []
    for user_id in sorted(user_ids):
        user = db.session.get(User, user_id)
        if user is None:
            continue
        cells = []
        total = 0.0
        solved = 0
        last_time = None
        for problem in problems:
            key = (user_id, problem.id)
            sub = best.get(key)
            if sub is None:
                cells.append({
                    "problemId": problem.id,
                    "score": 0,
                    "status": "none",
                    "attempts": attempts.get(key, 0),
                })
                continue
            score = max(0.0, min(float(sub.score or 0), float(problem.points or 100)))
            total += score
            if score >= float(problem.points or 100):
                solved += 1
            if sub.created_at and (last_time is None or sub.created_at > last_time):
                last_time = sub.created_at
            cells.append({
                "problemId": problem.id,
                "score": round(score, 2),
                "status": sub.status,
                "submitTime": iso(sub.created_at),
                "attempts": attempts.get(key, 0),
            })
        rows.append({
            "userId": user.id,
            "username": user.username,
            "nickname": user.nickname or user.username,
            "totalScore": round(total, 2),
            "solvedCount": solved,
            "cells": cells,
            "_last": last_time,
        })

    # Stable IOI tie break: total score descending, latest best-score time ascending,
    # then user id. `None` sorts after participants with a scored submission.
    rows.sort(key=lambda row: (-row["totalScore"], row["_last"] is None, row["_last"], row["userId"]))
    for index, row in enumerate(rows, start=1):
        row["rank"] = index
        row.pop("_last", None)

    return {
        "contestId": contest_id,
        "format": contest.format,
        "problems": [{"id": p.id, "title": p.title} for p in problems],
        "rows": rows,
        "updatedAt": iso(now),
        "frozen": frozen,
    }


def global_ranking():
    users = User.query.filter(User.role != "guest").order_by(User.id.asc()).all()
    submissions = Submission.query.filter(Submission.status.in_(TERMINAL_STATUSES)).all()
    best = {}
    for sub in submissions:
        key = (sub.user_id, sub.problem_id)
        current = best.get(key)
        score = float(sub.score or 0)
        if current is None or score > float(current.score or 0) or (
            score == float(current.score or 0)
            and (sub.created_at or utcnow()) < (current.created_at or utcnow())
        ):
            best[key] = sub
    items = []
    for user in users:
        mine = [sub for (uid, _), sub in best.items() if uid == user.id]
        items.append({
            "userId": user.id,
            "username": user.username,
            "nickname": user.nickname or user.username,
            "solvedCount": sum(1 for sub in mine if sub.status == "accepted"),
            "acceptedCount": sum(1 for sub in mine if sub.status == "accepted"),
            "submittedCount": Submission.query.filter_by(user_id=user.id).count(),
            "totalScore": round(sum(float(sub.score or 0) for sub in mine), 2),
        })
    items.sort(key=lambda item: (-item["totalScore"], -item["solvedCount"], item["userId"]))
    for index, item in enumerate(items, start=1):
        item["rank"] = index
    return items
