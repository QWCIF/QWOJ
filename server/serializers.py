from .utils import iso


def user_dict(user):
    return {
        "id": user.id,
        "username": user.username,
        "nickname": user.nickname or user.username,
        "realName": user.real_name or "",
        "studentNo": user.student_no or "",
        "className": user.class_name or "",
        "email": user.email or "",
        "role": user.role,
        "createdAt": iso(user.created_at),
    }


def problem_dict(problem):
    submitted, accepted, my_status = _stats(problem.id)
    return {
        "id": problem.id,
        "title": problem.title,
        "difficulty": problem.difficulty,
        "tags": problem.tags,
        "timeLimit": problem.time_limit,
        "memoryLimit": problem.memory_limit,
        "acceptedCount": accepted,
        "submittedCount": submitted,
        "passRate": round(accepted / submitted, 4) if submitted else 0,
        "myStatus": my_status,
        "languages": problem.languages,
    }


def problem_detail(problem):
    data = problem_dict(problem)
    data.update({
        "description": problem.description,
        "inputFormat": problem.input_format,
        "outputFormat": problem.output_format,
        "samples": problem.samples,
        "hint": problem.hint,
        "source": problem.source,
        "points": problem.points,
        "judgeMode": problem.judge_mode,
        "subtasks": problem.subtasks,
        "taskKey": problem.task_key,
    })
    return data


def submission_dict(sub):
    from .extensions import db
    from .models import Problem, User
    problem = db.session.get(Problem, sub.problem_id)
    user = db.session.get(User, sub.user_id)
    return {
        "id": sub.id,
        "problemId": sub.problem_id,
        "problemTitle": problem.title if problem else "",
        "contestId": sub.contest_id,
        "userId": sub.user_id,
        "username": user.username if user else "",
        "nickname": user.nickname if user else "",
        "language": sub.language,
        "status": sub.status,
        "score": round(float(sub.score or 0), 2),
        "timeUsed": sub.time_used or 0,
        "memoryUsed": sub.memory_used or 0,
        "createdAt": iso(sub.created_at),
    }


def contest_dict(contest):
    from .extensions import db
    from .models import ContestProblem, ContestParticipant
    count = ContestProblem.query.filter_by(contest_id=contest.id).count()
    participants = ContestParticipant.query.filter_by(contest_id=contest.id).count()
    return {
        "id": contest.id,
        "title": contest.title,
        "description": contest.description or "",
        "startTime": iso(contest.start_time),
        "endTime": iso(contest.end_time),
        "status": contest.status,
        "format": contest.format,
        "languages": contest.languages,
        "freezeAt": iso(contest.freeze_at),
        "problemIds": [
            row.problem_id
            for row in ContestProblem.query.filter_by(contest_id=contest.id)
            .order_by(ContestProblem.ordinal.asc())
            .all()
        ],
        "problemCount": count,
        "participantCount": participants,
    }


def contest_detail(contest):
    from .extensions import db
    from .models import ContestProblem, Problem
    data = contest_dict(contest)
    links = ContestProblem.query.filter_by(contest_id=contest.id).order_by(
        ContestProblem.ordinal.asc(), ContestProblem.id.asc()
    ).all()
    problems = [db.session.get(Problem, link.problem_id) for link in links]
    data["problems"] = [problem_dict(p) for p in problems if p is not None]
    return data


def announcement_dict(item):
    return {
        "id": item.id,
        "title": item.title,
        "content": item.content or "",
        "pinned": bool(item.pinned),
        "createdAt": iso(item.created_at),
    }


def _stats(problem_id):
    from .models import Submission
    from flask_jwt_extended import get_jwt_identity, verify_jwt_in_request
    base = Submission.query.filter_by(problem_id=problem_id)
    submitted = base.count()
    accepted = base.filter_by(status="accepted").with_entities(Submission.user_id).distinct().count()
    my_status = "none"
    try:
        verify_jwt_in_request(optional=True)
        identity = get_jwt_identity()
        if identity:
            mine = base.filter_by(user_id=int(identity))
            if mine.filter_by(status="accepted").count():
                my_status = "accepted"
            elif mine.count():
                my_status = "attempted"
    except Exception:
        pass
    return submitted, accepted, my_status
