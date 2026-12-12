"""模型 -> 前端 JSON 的转换。"""


from sqlalchemy import func, select

from .models import (
    Announcement,
    Contest,
    ContestParticipant,
    ContestProblem,
    Problem,
    Submission,
    User,
    iso,
)


def user_dict(user: User, *, private: bool = True) -> dict:
    data = {
        "id": user.id,
        "username": user.username,
        "nickname": user.nickname or user.username,
        "email": user.email or "",
        "role": user.role,
        "createdAt": iso(user.created_at),
        "realName": user.real_name or "",
        "studentNo": user.student_no or "",
        "className": user.class_name or "",
    }
    if private:
        data["studentNo"] = user.student_no or ""
    return data


def problem_stats(db, problem_ids: list[int], user_id: int | None = None) -> dict[int, dict]:
    """一次性算出题目列表需要的提交统计，避免 N+1。"""
    stats = {pid: {"submitted": 0, "accepted": 0, "mine": "none"} for pid in problem_ids}
    if not problem_ids:
        return stats

    rows = db.execute(
        select(Submission.problem_id, func.count(Submission.id))
        .where(Submission.problem_id.in_(problem_ids))
        .group_by(Submission.problem_id)
    ).all()
    for pid, count in rows:
        stats[pid]["submitted"] = int(count)

    rows = db.execute(
        select(Submission.problem_id, func.count(func.distinct(Submission.user_id)))
        .where(
            Submission.problem_id.in_(problem_ids),
            Submission.status == "accepted",
        )
        .group_by(Submission.problem_id)
    ).all()
    for pid, count in rows:
        stats[pid]["accepted"] = int(count)

    if user_id:
        rows = db.execute(
            select(Submission.problem_id, Submission.status)
            .where(
                Submission.problem_id.in_(problem_ids),
                Submission.user_id == user_id,
            )
        ).all()
        seen: dict[int, str] = {}
        for pid, status in rows:
            if status == "accepted":
                seen[pid] = "accepted"
            elif pid not in seen:
                seen[pid] = "attempted"
        for pid, mine in seen.items():
            stats[pid]["mine"] = mine
    return stats


def problem_dict(problem: Problem, stats: dict | None = None) -> dict:
    stats = stats or {"submitted": 0, "accepted": 0, "mine": "none"}
    submitted = stats["submitted"]
    accepted = stats["accepted"]
    return {
        "id": problem.id,
        "title": problem.title,
        "difficulty": problem.difficulty,
        "tags": problem.tags,
        "timeLimit": problem.time_limit,
        "memoryLimit": problem.memory_limit,
        "points": problem.points,
        "acceptedCount": accepted,
        "submittedCount": submitted,
        "passRate": round(accepted / submitted, 4) if submitted else 0,
        "myStatus": stats["mine"],
        "languages": problem.languages,
        "checker": bool(problem.checker),
    }


def problem_detail(problem: Problem, stats: dict | None = None) -> dict:
    data = problem_dict(problem, stats)
    data.update(
        {
            "description": problem.description or "",
            "inputFormat": problem.input_format or "",
            "outputFormat": problem.output_format or "",
            "samples": problem.samples,
            "hint": problem.hint or "",
            "source": problem.source or "",
            "taskKey": problem.task_key,
            "judgeMode": problem.judge_mode,
            "checkerName": problem.checker or "",
        }
    )
    return data


def contest_problem_ids(db, contest_id: int) -> list[int]:
    rows = db.execute(
        select(ContestProblem.problem_id)
        .where(ContestProblem.contest_id == contest_id)
        .order_by(ContestProblem.ordinal.asc(), ContestProblem.id.asc())
    ).all()
    return [row[0] for row in rows]


def contest_participant_count(db, contest_id: int) -> int:
    return int(
        db.execute(
            select(func.count(ContestParticipant.id)).where(
                ContestParticipant.contest_id == contest_id
            )
        ).scalar()
        or 0
    )


def contest_dict(contest: Contest, db, user: User | None = None) -> dict:
    registered = False
    if user is not None:
        registered = (
            db.execute(
                select(ContestParticipant.id).where(
                    ContestParticipant.contest_id == contest.id,
                    ContestParticipant.user_id == user.id,
                )
            ).first()
            is not None
        )
    data = {
        "id": contest.id,
        "title": contest.title,
        "description": contest.description or "",
        "startTime": iso(contest.start_time),
        "endTime": iso(contest.end_time),
        "status": contest.status,
        "format": contest.format,
        "problemIds": contest_problem_ids(db, contest.id),
        "participantCount": contest_participant_count(db, contest.id),
        "languages": contest.languages,
        "freezeAt": iso(contest.freeze_at),
        "announcement": contest.announcement or "",
        "registered": registered,
    }
    return data


def contest_detail(contest: Contest, db, user: User | None = None) -> dict:
    data = contest_dict(contest, db, user)
    ids = data["problemIds"]
    problems = (
        db.execute(select(Problem).where(Problem.id.in_(ids))).scalars().all() if ids else []
    )
    by_id = {problem.id: problem for problem in problems}
    ordered = [by_id[pid] for pid in ids if pid in by_id]
    stats = problem_stats(db, [problem.id for problem in ordered], user.id if user else None)
    data["problems"] = [problem_dict(problem, stats[problem.id]) for problem in ordered]
    return data


def submission_dict(db, submission: Submission) -> dict:
    problem = db.get(Problem, submission.problem_id)
    user = db.get(User, submission.user_id)
    return {
        "id": submission.id,
        "problemId": submission.problem_id,
        "problemTitle": problem.title if problem else "",
        "contestId": submission.contest_id,
        "userId": submission.user_id,
        "username": user.username if user else "",
        "nickname": (user.nickname or user.username) if user else "",
        "language": submission.language,
        "status": submission.status,
        "score": round(float(submission.score or 0), 2),
        "timeUsed": submission.time_used or 0,
        "memoryUsed": submission.memory_used or 0,
        "createdAt": iso(submission.created_at),
    }


def announcement_dict(item: Announcement) -> dict:
    return {
        "id": item.id,
        "title": item.title,
        "content": item.content or "",
        "pinned": bool(item.pinned),
        "createdAt": iso(item.created_at),
    }


def paginate(query, page: int, size: int, mapper) -> dict:
    total = int(query.order_by(None).count())
    items = query.offset((page - 1) * size).limit(size).all()
    return {
        "items": [mapper(item) for item in items],
        "total": total,
        "page": page,
        "pageSize": size,
    }
