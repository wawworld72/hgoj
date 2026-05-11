from pydantic import BaseModel, EmailStr
from datetime import datetime
from models.user import UserRole


class UserOut(BaseModel):
    id: int
    email: EmailStr
    name: str
    avatar_url: str | None
    role: UserRole
    created_at: datetime

    model_config = {"from_attributes": True}
