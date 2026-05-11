from sqlalchemy import String, Text, Integer, ForeignKey, DateTime, JSON, Float
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.sql import func
from datetime import datetime
import enum
from core.database import Base


class SubmissionStatus(str, enum.Enum):
    queued = "queued"
    running = "running"
    accepted = "accepted"
    wrong_answer = "wrong_answer"
    time_limit_exceeded = "time_limit_exceeded"
    memory_limit_exceeded = "memory_limit_exceeded"
    runtime_error = "runtime_error"
    compile_error = "compile_error"


class Language(str, enum.Enum):
    python3 = "python3"
    cpp17 = "cpp17"
    java17 = "java17"
    javascript = "javascript"


class Submission(Base):
    __tablename__ = "submissions"

    id: Mapped[int] = mapped_column(primary_key=True)
    problem_id: Mapped[int] = mapped_column(ForeignKey("problems.id"))
    assignment_id: Mapped[int | None] = mapped_column(ForeignKey("assignments.id"), nullable=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    language: Mapped[Language] = mapped_column(String(32))
    source_code: Mapped[str] = mapped_column(Text)
    status: Mapped[SubmissionStatus] = mapped_column(String(32), default=SubmissionStatus.queued)
    verdict_detail: Mapped[dict | None] = mapped_column(JSON)
    score: Mapped[float] = mapped_column(Float, default=0.0)
    passed_cases: Mapped[int] = mapped_column(Integer, default=0)
    total_cases: Mapped[int] = mapped_column(Integer, default=0)
    compile_output: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    judged_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    problem: Mapped["Problem"] = relationship(back_populates="submissions")
    user: Mapped["User"] = relationship(back_populates="submissions")
    assignment: Mapped["Assignment | None"] = relationship(back_populates="submissions")
    grade_syncs: Mapped[list["GradeSync"]] = relationship(back_populates="submission")
