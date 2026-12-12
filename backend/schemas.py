"""请求体模型（Pydantic v2）。"""


from pydantic import BaseModel, ConfigDict, Field


class _Base(BaseModel):
    model_config = ConfigDict(extra="ignore")


class LoginPayload(_Base):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=128)


class RegisterPayload(_Base):
    username: str = Field(min_length=3, max_length=32)
    password: str = Field(min_length=6, max_length=128)
    nickname: str = Field(default="", max_length=64)
    email: str = Field(default="", max_length=128)


class JudgeSubmitPayload(_Base):
    problemId: int
    language: str
    source_content: str
    contestId: int | None = None


class ContestPayload(_Base):
    title: str = Field(default="", max_length=200)
    description: str = ""
    startTime: str | None = None
    endTime: str | None = None
    format: str = "ioi"
    problemIds: list[int] = Field(default_factory=list)
    languages: list[str] = Field(default_factory=list)
    freezeAt: str | None = None
    announcement: str = ""


class ParticipantsPayload(_Base):
    userIds: list[int] = Field(default_factory=list)


class AnnouncementPayload(_Base):
    title: str = Field(default="", max_length=200)
    content: str = ""
    pinned: bool = False


class UserCreatePayload(_Base):
    username: str
    password: str = ""
    nickname: str = ""
    email: str = ""
    realName: str = ""
    studentNo: str = ""
    className: str = ""
    role: str = "student"


class UserUpdatePayload(_Base):
    nickname: str | None = None
    email: str | None = None
    realName: str | None = None
    studentNo: str | None = None
    className: str | None = None
    role: str | None = None
    password: str | None = None


class ProblemCreatePayload(_Base):
    """题目不由 QWOJ 维护，仅用于返回清晰的 409。"""

    title: str = ""
