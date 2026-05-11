from sqlalchemy import String, Integer, ForeignKey, DateTime, JSON
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.sql import func
from datetime import datetime
from core.database import Base


class GradeSyncStatus(str):
    pending = "pending"
    synced = "synced"
    failed = "failed"


class GradeSync(Base):
    __tablename__ = "grade_syncs"

    id: Mapped[int] = mapped_column(primary_key=True)
    submission_id: Mapped[int] = mapped_column(ForeignKey("submissions.id"))
    assignment_id: Mapped[int] = mapped_column(ForeignKey("assignments.id"))
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    status: Mapped[str] = mapped_column(String(32), default="pending")
    classroom_response: Mapped[dict | None] = mapped_column(JSON)
    retries: Mapped[int] = mapped_column(Integer, default=0)
    last_attempt_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    submission: Mapped["Submission"] = relationship(back_populates="grade_syncs")
    assignment: Mapped["Assignment"] = relationship(back_populates="grade_syncs")
    user: Mapped["User"] = relationship()
