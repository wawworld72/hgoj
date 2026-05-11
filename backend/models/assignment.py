from sqlalchemy import String, Integer, Boolean, ForeignKey, DateTime, Float
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.sql import func
from datetime import datetime
from core.database import Base


class Assignment(Base):
    __tablename__ = "assignments"

    id: Mapped[int] = mapped_column(primary_key=True)
    problem_id: Mapped[int] = mapped_column(ForeignKey("problems.id"))
    classroom_course_id: Mapped[str] = mapped_column(String(128))
    classroom_coursework_id: Mapped[str | None] = mapped_column(String(128))
    classroom_course_name: Mapped[str] = mapped_column(String(255))
    due_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    max_score: Mapped[float] = mapped_column(Float, default=100.0)
    partial_credit: Mapped[bool] = mapped_column(Boolean, default=False)
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    problem: Mapped["Problem"] = relationship(back_populates="assignments")
    creator: Mapped["User"] = relationship()
    submissions: Mapped[list["Submission"]] = relationship(back_populates="assignment")
    grade_syncs: Mapped[list["GradeSync"]] = relationship(back_populates="assignment")
