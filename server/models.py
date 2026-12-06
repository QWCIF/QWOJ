import json

from .extensions import db
from .timeutil import utcnow


class JsonMixin:
    def get_json(self, name, default):
        raw = getattr(self, name, None)
        if not raw:
            return default
        try:
            return json.loads(raw)
        except (TypeError, ValueError):
            return default

    def set_json(self, name, value):
        setattr(self, name, json.dumps(value, ensure_ascii=False))


class User(db.Model):
    __tablename__ = "users"
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(64), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    nickname = db.Column(db.String(64), nullable=False, default="")
    real_name = db.Column(db.String(64), default="")
    student_no = db.Column(db.String(64), default="", index=True)
    class_name = db.Column(db.String(64), default="")
    email = db.Column(db.String(128), default="")
    role = db.Column(db.String(16), nullable=False, default="student")
    created_at = db.Column(db.DateTime, default=utcnow)


class Problem(db.Model, JsonMixin):
    __tablename__ = "problems"
    id = db.Column(db.Integer, primary_key=True)
    task_key = db.Column(db.String(64), unique=True, nullable=False, index=True)
    title = db.Column(db.String(200), nullable=False, default="")
    difficulty = db.Column(db.String(24), default="entry")
    tags_json = db.Column(db.Text, default="[]")
    time_limit = db.Column(db.Integer, default=1000)
    memory_limit = db.Column(db.Integer, default=256)
    points = db.Column(db.Integer, default=100)
    description = db.Column(db.Text, default="")
    input_format = db.Column(db.Text, default="")
    output_format = db.Column(db.Text, default="")
    samples_json = db.Column(db.Text, default="[]")
    hint = db.Column(db.Text, default="")
    source = db.Column(db.String(200), default="")
    languages_json = db.Column(db.Text, default="[]")
    repo_path = db.Column(db.String(255), default="")
    judge_mode = db.Column(db.String(16), default="ioi")
    subtasks_json = db.Column(db.Text, default="[]")
    meta_json = db.Column(db.Text, default="{}")
    synced_at = db.Column(db.DateTime, default=utcnow)

    @property
    def tags(self):
        return self.get_json("tags_json", [])

    @property
    def languages(self):
        return self.get_json("languages_json", [])

    @property
    def samples(self):
        return self.get_json("samples_json", [])

    @property
    def subtasks(self):
        return self.get_json("subtasks_json", [])


class Contest(db.Model, JsonMixin):
    __tablename__ = "contests"
    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(200), nullable=False)
    description = db.Column(db.Text, default="")
    start_time = db.Column(db.DateTime, nullable=False)
    end_time = db.Column(db.DateTime, nullable=False)
    format = db.Column(db.String(16), default="ioi")
    languages_json = db.Column(db.Text, default="[]")
    freeze_at = db.Column(db.DateTime, nullable=True)
    created_at = db.Column(db.DateTime, default=utcnow)

    @property
    def languages(self):
        return self.get_json("languages_json", [])

    @property
    def status(self):
        now = utcnow()
        if now < self.start_time:
            return "upcoming"
        if now > self.end_time:
            return "ended"
        return "running"


class ContestProblem(db.Model):
    __tablename__ = "contest_problems"
    id = db.Column(db.Integer, primary_key=True)
    contest_id = db.Column(db.Integer, db.ForeignKey("contests.id"), nullable=False, index=True)
    problem_id = db.Column(db.Integer, db.ForeignKey("problems.id"), nullable=False, index=True)
    ordinal = db.Column(db.Integer, default=0)
    __table_args__ = (db.UniqueConstraint("contest_id", "problem_id"),)


class ContestParticipant(db.Model):
    __tablename__ = "contest_participants"
    id = db.Column(db.Integer, primary_key=True)
    contest_id = db.Column(db.Integer, db.ForeignKey("contests.id"), nullable=False, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    registered_at = db.Column(db.DateTime, default=utcnow)
    __table_args__ = (db.UniqueConstraint("contest_id", "user_id"),)


class Submission(db.Model):
    __tablename__ = "submissions"
    id = db.Column(db.Integer, primary_key=True)
    external_id = db.Column(db.String(64), unique=True, nullable=False, index=True)
    problem_id = db.Column(db.Integer, db.ForeignKey("problems.id"), nullable=False, index=True)
    contest_id = db.Column(db.Integer, db.ForeignKey("contests.id"), nullable=True, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    language = db.Column(db.String(24), nullable=False)
    qwoi_lang = db.Column(db.String(24), nullable=False)
    code = db.Column(db.Text, nullable=False)
    status = db.Column(db.String(32), nullable=False, default="pending", index=True)
    verdict = db.Column(db.String(8), default="")
    score = db.Column(db.Float, default=0.0)
    time_used = db.Column(db.Integer, default=0)
    memory_used = db.Column(db.Integer, default=0)
    compile_msg = db.Column(db.Text, default="")
    result_json = db.Column(db.Text, default="")
    github_run_id = db.Column(db.String(32), default="", index=True)
    error_message = db.Column(db.String(500), default="")
    created_at = db.Column(db.DateTime, default=utcnow, index=True)
    judged_at = db.Column(db.DateTime, nullable=True)


class JudgeRun(db.Model):
    __tablename__ = "judge_runs"
    id = db.Column(db.Integer, primary_key=True)
    submission_id = db.Column(db.Integer, db.ForeignKey("submissions.id"), nullable=False, index=True)
    github_run_id = db.Column(db.String(32), unique=True, nullable=True, index=True)
    run_number = db.Column(db.Integer, default=0)
    run_name = db.Column(db.String(255), default="")
    state = db.Column(db.String(32), default="dispatched")
    artifact_name = db.Column(db.String(255), default="")
    created_at = db.Column(db.DateTime, default=utcnow)


class Announcement(db.Model):
    __tablename__ = "announcements"
    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(200), nullable=False)
    content = db.Column(db.Text, default="")
    pinned = db.Column(db.Boolean, default=False)
    created_at = db.Column(db.DateTime, default=utcnow)
