import math

from ..extensions import db
from ..timeutil import iso, utcnow
from ..models import Contest, ContestParticipant, ContestProblem, Problem, Submission, User
from ..languages import TERMINAL_STATUSES


def _before_freeze(contest, now):
    return bool(contest.freeze_at and contest.freeze_at <= now and now < contest.end_time)


def _valid_submission(sub, contest, user_ids, problem_ids, now, frozen):
    if sub.status not in TERMINAL_STATUSES:
        return False
    if sub.user_id not in user_ids or sub.problem_id not in problem_ids:
        return False
    if sub.created_at is None or sub.created_at < contest.start_time or sub.created_at >= contest.end_time:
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
        if contest is not None and not _valid_submission(sub, contest, user_ids, problem_ids, now or utcnow(), frozen):
            continue
        if sub.user_id not in user_ids or sub.problem_id not in problem_ids:
            continue
        key = (sub.user_id, sub.problem_id)
        attempts[key] = attempts.get(key, 0) + 1
        current = best.get(key)
        score = float(sub.score or 0)
        current_score = float(current.score or 0) if current else -math.inf
        current_time = current.created_at if current else None
        candidate_time = sub.created_at
        if current is None or score > current_score or (
            score == current_score and candidate_time is not None
            and (current_time is None or candidate_time > current_time)
        ):
            best[key] = sub
    return best, attempts


def contest_rank(contest_id, now=None):
    contest = db.session.get(Contest, contest_id)
    if contest is None:
        return None
    now = now or utcnow()
    frozen = _before_freeze(contest, now)
    links = ContestProblem.query.filter_by(contest_id=contest_id).order_by(
        ContestProblem.ordinal.asc(), ContestProblem.id.asc()
    ).all()
    problems = [db.session.get(Problem, link.problem_id) for link in links]
    problems = [problem for problem in problems if problem is not None]
    problem_ids = {problem.id for problem in problems}

    registrations = ContestParticipant.query.filter_by(contest_id=contest_id).all()
    user_ids = {registration.user_id for registration in registrations}
    if not user_ids:
        user_ids = {
            row[0] for row in db.session.query(Submission.user_id)
            .filter(Submission.contest_id == contest_id).distinct().all()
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
        latest_best_time = None
        for problem in problems:
            key = (user_id, problem.id)
            submission = best.get(key)
            if submission is None:
                cells.append({"problemId": problem.id, "score": 0, "status": "none", "attempts": attempts.get(key, 0)})
                continue
            points = float(problem.points or 100)
            score = max(0.0, min(float(submission.score or 0), points))
            total += score
            if score >= points:
                solved += 1
            if submission.created_at and (latest_best_time is None or submission.created_at > latest_best_time):
                latest_best_time = submission.created_at
            cells.append({
                "problemId": problem.id,
                "score": round(score, 2),
                "status": submission.status,
                "submitTime": iso(submission.created_at),
                "attempts": attempts.get(key, 0),
            })
        rows.append({
            "userId": user.id,
            "username": user.username,
            "nickname": user.nickname or user.username,
            "totalScore": round(total, 2),
            "solvedCount": solved,
            "cells": cells,
            "_last": latest_best_time,
        })

    rows.sort(key=lambda row: (-row["totalScore"], row["_last"] is None, row["_last"], row["userId"]))
    for rank, row in enumerate(rows, start=1):
        row["rank"] = rank
        row.pop("_last", None)
    return {
        "contestId": contest_id,
        "format": contest.format,
        "problems": [{"id": problem.id, "title": problem.title, "points": problem.points or 100} for problem in problems],
        "rows": rows,
        "updatedAt": iso(now),
        "frozen": frozen,
    }


def global_ranking():
    users = User.query.filter(User.role != "guest").order_by(User.id.asc()).all()
    submissions = Submission.query.filter(Submission.status.in_(TERMINAL_STATUSES)).all()
    best = {}
    for submission in submissions:
        key = (submission.user_id, submission.problem_id)
        current = best.get(key)
        score = float(submission.score or 0)
        if current is None or score > float(current.score or 0) or (
            score == float(current.score or 0)
            and submission.created_at and (current.created_at is None or submission.created_at > current.created_at)
        ):
            best[key] = submission
    items = []
    for user in users:
        mine = [submission for (uid, _), submission in best.items() if uid == user.id]
        items.append({
            "userId": user.id,
            "username": user.username,
            "nickname": user.nickname or user.username,
            "solvedCount": sum(1 for submission in mine if submission.status == "accepted"),
            "acceptedCount": sum(1 for submission in mine if submission.status == "accepted"),
            "submittedCount": Submission.query.filter_by(user_id=user.id).count(),
            "totalScore": round(sum(float(submission.score or 0) for submission in mine), 2),
        })
    items.sort(key=lambda item: (-item["totalScore"], -item["solvedCount"], item["userId"]))
    for rank, item in enumerate(items, start=1):
        item["rank"] = rank
    return items
