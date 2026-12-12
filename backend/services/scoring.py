"""榜单计算：比赛 IOI 榜单 + 全站榜。"""


from datetime import datetime

from sqlalchemy import select

from ..models import (
    Contest,
    ContestParticipant,
    ContestProblem,
    Problem,
    Submission,
    User,
    iso,
    utcnow,
)

TERMINAL_STATUSES = {
    "accepted",
    "wrong_answer",
    "time_limit_exceeded",
    "memory_limit_exceeded",
    "runtime_error",
    "compile_error",
    "system_error",
}


def _frozen(contest: Contest, now: datetime) -> bool:
    return bool(
        contest.freeze_at
        and contest.start_time <= contest.freeze_at
        and contest.freeze_at <= now < contest.end_time
    )


def contest_rank(db, contest: Contest, now: datetime | None = None) -> dict:
    now = now or utcnow()
    frozen = _frozen(contest, now)

    links = (
        db.execute(
            select(ContestProblem)
            .where(ContestProblem.contest_id == contest.id)
            .order_by(ContestProblem.ordinal.asc(), ContestProblem.id.asc())
        )
        .scalars()
        .all()
    )
    problems = [
        problem
        for problem in (db.get(Problem, link.problem_id) for link in links)
        if problem is not None
    ]
    problem_ids = {problem.id for problem in problems}

    participant_ids = {
        row[0]
        for row in db.execute(
            select(ContestParticipant.user_id).where(
                ContestParticipant.contest_id == contest.id
            )
        ).all()
    }

    submissions = (
        db.execute(
            select(Submission).where(Submission.contest_id == contest.id)
        )
        .scalars()
        .all()
    )

    if not participant_ids:
        # 没有登记参赛名单时，比赛期间提交过的人自动进入榜单
        participant_ids = {submission.user_id for submission in submissions}

    valid: list[Submission] = []
    for submission in submissions:
        if submission.status not in TERMINAL_STATUSES:
            continue
        if submission.user_id not in participant_ids:
            continue
        if submission.problem_id not in problem_ids:
            continue
        if submission.created_at is None:
            continue
        if submission.created_at < contest.start_time:
            continue
        if submission.created_at >= contest.end_time:
            continue
        if frozen and submission.created_at >= contest.freeze_at:
            continue
        valid.append(submission)

    best: dict[tuple[int, int], Submission] = {}
    attempts: dict[tuple[int, int], int] = {}
    for submission in valid:
        key = (submission.user_id, submission.problem_id)
        attempts[key] = attempts.get(key, 0) + 1
        current = best.get(key)
        if current is None:
            best[key] = submission
            continue
        left = float(submission.score or 0)
        right = float(current.score or 0)
        if left > right or (
            left == right and submission.created_at < current.created_at
        ):
            best[key] = submission

    rows = []
    for user_id in sorted(participant_ids):
        user = db.get(User, user_id)
        if user is None:
            continue
        cells = []
        total = 0.0
        solved = 0
        last_improvement: datetime | None = None
        for problem in problems:
            key = (user_id, problem.id)
            submission = best.get(key)
            if submission is None:
                cells.append(
                    {
                        "problemId": problem.id,
                        "score": 0,
                        "status": "none",
                        "attempts": attempts.get(key, 0),
                    }
                )
                continue
            points = float(problem.points or 100)
            score = max(0.0, min(float(submission.score or 0), points))
            total += score
            if points > 0 and score >= points:
                solved += 1
            if submission.created_at and (
                last_improvement is None or submission.created_at > last_improvement
            ):
                last_improvement = submission.created_at
            cells.append(
                {
                    "problemId": problem.id,
                    "score": round(score, 2),
                    "status": submission.status,
                    "submitTime": iso(submission.created_at),
                    "attempts": attempts.get(key, 0),
                }
            )
        rows.append(
            {
                "userId": user.id,
                "username": user.username,
                "nickname": user.nickname or user.username,
                "totalScore": round(total, 2),
                "solvedCount": solved,
                "cells": cells,
                "_last": last_improvement,
            }
        )

    rows.sort(
        key=lambda row: (
            -row["totalScore"],
            row["_last"] is not None,
            row["_last"] or now,
            row["userId"],
        )
    )
    for rank, row in enumerate(rows, start=1):
        row["rank"] = rank
        row.pop("_last", None)

    return {
        "contestId": contest.id,
        "format": contest.format,
        "problems": [
            {"id": problem.id, "title": problem.title, "points": problem.points or 100}
            for problem in problems
        ],
        "rows": rows,
        "updatedAt": iso(now),
        "frozen": frozen,
    }


def global_rankings(db) -> list[dict]:
    users = (
        db.execute(select(User).where(User.role == "student").order_by(User.id.asc()))
        .scalars()
        .all()
    )
    submissions = (
        db.execute(
            select(Submission).where(Submission.status.in_(TERMINAL_STATUSES))
        )
        .scalars()
        .all()
    )

    best: dict[tuple[int, int], Submission] = {}
    submitted_counts: dict[int, int] = {}
    for submission in submissions:
        submitted_counts[submission.user_id] = submitted_counts.get(submission.user_id, 0) + 1
        key = (submission.user_id, submission.problem_id)
        current = best.get(key)
        if current is None:
            best[key] = submission
            continue
        left = float(submission.score or 0)
        right = float(current.score or 0)
        if left > right or (
            left == right
            and submission.created_at
            and (current.created_at is None or submission.created_at < current.created_at)
        ):
            best[key] = submission

    items = []
    for user in users:
        if user.id not in submitted_counts:
            continue
        mine = [submission for (uid, _pid), submission in best.items() if uid == user.id]
        total = 0.0
        solved = 0
        for submission in mine:
            problem = db.get(Problem, submission.problem_id)
            points = float(problem.points if problem and problem.points else 100)
            score = max(0.0, min(float(submission.score or 0), points))
            total += score
            if points > 0 and score >= points:
                solved += 1
        items.append(
            {
                "userId": user.id,
                "username": user.username,
                "nickname": user.nickname or user.username,
                "solvedCount": solved,
                "acceptedCount": solved,
                "submittedCount": submitted_counts.get(user.id, 0),
                "totalScore": round(total, 2),
            }
        )

    items.sort(
        key=lambda item: (-item["totalScore"], -item["solvedCount"], item["userId"])
    )
    for rank, item in enumerate(items, start=1):
        item["rank"] = rank
    return items
