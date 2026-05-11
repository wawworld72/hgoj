from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    # App
    app_name: str = "HGOJ"
    debug: bool = False
    secret_key: str
    frontend_url: str = "http://localhost:3000"

    # Database
    database_url: str

    # Redis
    redis_url: str = "redis://localhost:6379"

    # Google OAuth
    google_client_id: str
    google_client_secret: str
    google_redirect_uri: str = "http://localhost:8000/auth/callback"

    # Google Classroom scopes
    google_scopes: list[str] = [
        "openid",
        "email",
        "profile",
        "https://www.googleapis.com/auth/classroom.courses.readonly",
        "https://www.googleapis.com/auth/classroom.coursework.students",
        "https://www.googleapis.com/auth/classroom.rosters.readonly",
    ]

    # Judge
    judge_image_prefix: str = "hgoj-sandbox"
    judge_network: str = "none"
    judge_cpu_period: int = 100000
    judge_cpu_quota: int = 50000  # 0.5 CPUs
    judge_pids_limit: int = 64
    submission_rate_limit: int = 10  # per minute per user

    class Config:
        env_file = ".env"


@lru_cache
def get_settings() -> Settings:
    return Settings()
