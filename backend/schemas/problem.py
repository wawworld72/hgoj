from pydantic import BaseModel, field_validator
from datetime import datetime
import re


class TestCaseCreate(BaseModel):
    input: str
    expected_output: str
    is_sample: bool = False
    weight: int = 1
    ordinal: int = 0


class TestCaseOut(BaseModel):
    id: int
    input: str
    expected_output: str
    is_sample: bool
    weight: int
    ordinal: int

    model_config = {"from_attributes": True}


class ProblemCreate(BaseModel):
    title: str
    description_md: str
    constraints: str | None = None
    example_input: str | None = None
    example_output: str | None = None
    time_limit_ms: int = 2000
    memory_limit_mb: int = 256
    difficulty: str = "medium"
    is_published: bool = False

    @field_validator("time_limit_ms")
    @classmethod
    def validate_time_limit(cls, v: int) -> int:
        if not 100 <= v <= 10000:
            raise ValueError("time_limit_ms must be between 100 and 10000")
        return v

    @field_validator("memory_limit_mb")
    @classmethod
    def validate_memory_limit(cls, v: int) -> int:
        if not 16 <= v <= 1024:
            raise ValueError("memory_limit_mb must be between 16 and 1024")
        return v


class ProblemUpdate(BaseModel):
    title: str | None = None
    description_md: str | None = None
    constraints: str | None = None
    example_input: str | None = None
    example_output: str | None = None
    time_limit_ms: int | None = None
    memory_limit_mb: int | None = None
    difficulty: str | None = None
    is_published: bool | None = None


class ProblemOut(BaseModel):
    id: int
    title: str
    slug: str
    description_md: str
    constraints: str | None
    example_input: str | None
    example_output: str | None
    time_limit_ms: int
    memory_limit_mb: int
    difficulty: str
    is_published: bool
    author_id: int
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
