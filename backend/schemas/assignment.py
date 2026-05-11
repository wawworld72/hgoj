from pydantic import BaseModel
from datetime import datetime


class AssignmentCreate(BaseModel):
    problem_id: int
    classroom_course_id: str
    classroom_course_name: str
    due_at: datetime | None = None
    max_score: float = 100.0
    partial_credit: bool = False


class AssignmentOut(BaseModel):
    id: int
    problem_id: int
    classroom_course_id: str
    classroom_coursework_id: str | None
    classroom_course_name: str
    due_at: datetime | None
    max_score: float
    partial_credit: bool
    created_by: int
    created_at: datetime

    model_config = {"from_attributes": True}
