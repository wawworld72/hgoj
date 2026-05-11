from pydantic import BaseModel
from datetime import datetime
from models.submission import SubmissionStatus, Language


class SubmissionCreate(BaseModel):
    problem_id: int
    assignment_id: int | None = None
    language: Language
    source_code: str


class SubmissionOut(BaseModel):
    id: int
    problem_id: int
    assignment_id: int | None
    user_id: int
    language: Language
    status: SubmissionStatus
    verdict_detail: dict | None
    score: float
    passed_cases: int
    total_cases: int
    compile_output: str | None
    created_at: datetime
    judged_at: datetime | None

    model_config = {"from_attributes": True}
