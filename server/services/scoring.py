from ..extensions import db
from ..timeutil import iso, utcnow
from ..models import Contest, ContestParticipant, ContestProblem, Problem, Submission, User
from ..languages import TERMINAL_STATUSES


def _best_per_problem(submissions, user_ids, problem_ids):
    best = {}
    attempts = {}
    for sub in submissions:
        if sub.status not in TERMINAL_STATUSES:
            continue
        if sub.user_id not in user_ids or sub.problem_id not in problem_ids:
            continue
        key = (sub.user_id, sub.problem_id)
        attempts[key] = attempts.get(key, 0) + 1
        current = best.get(key)
        if current is None or (sub.score or 0) > (current.score or 0):
            best[key] = sub
        elif (sub.score or 0) == (current.score or 0) and sub.created_at < current.created_at:
            best[key] = sub
    return best, attempts


def contest_rank(contest_id):
    contest = db.session.get(Contest, contest_id)
    if contest is None:
        return None
    links = (
        ContestProblem.query.filter_by(contest_id=contest_id)
        .order_by(ContestProblem.ordinal.asc(), ContestProblem.id.asc())
        .all()
    )
    problems = [db.session.get(Problem, link.problem_id) for link in links]
    problems = [p for p in problems if p is not None]
    problem_ids = [p.id for p in problems]

    registrations = ContestParticipant.query.filter_by(contest_id=contest_id).all()
    user_ids = [r.user_id for r in registrations]
    if not user_ids:
        user_ids = [
            row[0]
            for row in db.session.query(Submission.user_id)
            .filter(Submission.contest_id == contest_id)
            .distinct()
            .all()
        ]
    submissions = Submission.query.filter_by(contest_id=contest_id).all()
    best, attempts = _best_per_problem(submissions, set(user_ids), set(problem_ids))

    rows = []
    for user_id in user_ids:
        user = db.session.get(User, user_id)
        if user is None:
            continue
        cells = []
        total = 0
        solved = 0
        last_time = None
        for problem in problems:
            sub = best.get((user_id, problem.id))
            if sub is None:
                cells.append({
                    "problemId": problem.id,
                    "score": 0,
                    "status": "none",
                    "attempts": attempts.get((user_id, problem.id), 0),
                })
                continue
            score = float(sub.score or 0)
            total += score
            if score >= float(problem.points or 100):
                solved += 1
            if last_time is None or sub.created_at > last_time:
                last_time = sub.created_at
            cells.append({
                "problemId": problem.id,
                "score": round(score, 2),
                "status": sub.status,
                "submitTime": sub.created_at.isoformat() + "Z" if sub.created_at else None,
                "attempts": attempts.get((user_id, problem.id), 0),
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

    rows.sort(key=lambda r: (-r["totalScore"], r["_last"] or 0, r["userId"]))
    for index, row in enumerate(rows, start=1):
        row["rank"] = index
        row.pop("_last", None)

    return {
        "contestId": contest_id,
        "format": contest.format,
        "problems": [{"id": p.id, "title": p.title} for p in problems],
        "rows": rows,
        "updatedAt": iso(utcnow()),
    }


def global_ranking():
    users = User.query.filter(User.role != "guest").all()
    submissions = Submission.query.filter(Submission.status.in_(TERMINAL_STATUSES)).all()
    best = {}
    for sub in submissions:
        key = (sub.user_id, sub.problem_id)
        current = best.get(key)
        if current is None or (sub.score or 0) > (current.score or 0):
            best[key] = sub
    items = []
    for user in users:
        mine = [s for (uid, _), s in best.items() if uid == user.id]
        total = sum(float(s.score or 0) for s in mine)
        solved = sum(1 for s in mine if s.status == "accepted")
        items.append({
            "userId": user.id,
            "username": user.username,
            "nickname": user.nickname or user.username,
            "solvedCount": solved,
            "acceptedCount": solved,
            "submittedCount": Submission.query.filter_by(user_id=user.id).count(),
            "totalScore": round(total, 2),
        })
    items.sort(key=lambda x: (-x["totalScore"], -x["solvedCount"], x["userId"]))
    for index, item in enumerate(items, start=1):
        item["rank"] = index
    return items
