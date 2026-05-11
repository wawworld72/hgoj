from datetime import datetime
from googleapiclient.discovery import build
from google.oauth2.credentials import Credentials
from google.auth.transport.requests import Request as GoogleRequest
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from core.config import get_settings
from models.user import User

settings = get_settings()


def _build_credentials(user: User) -> Credentials:
    return Credentials(
        token=user.google_access_token,
        refresh_token=user.google_refresh_token,
        token_uri="https://oauth2.googleapis.com/token",
        client_id=settings.google_client_id,
        client_secret=settings.google_client_secret,
        scopes=settings.google_scopes,
    )


async def _get_user(user_id: int, db: AsyncSession) -> User:
    result = await db.execute(select(User).where(User.id == user_id))
    return result.scalar_one()


def _maybe_refresh(creds: Credentials) -> Credentials:
    if creds.expired and creds.refresh_token:
        creds.refresh(GoogleRequest())
    return creds


async def list_courses(user_id: int, db: AsyncSession) -> list[dict]:
    user = await _get_user(user_id, db)
    creds = _maybe_refresh(_build_credentials(user))
    service = build("classroom", "v1", credentials=creds, cache_discovery=False)
    resp = service.courses().list(teacherId="me", courseStates=["ACTIVE"]).execute()
    return resp.get("courses", [])


async def create_coursework(
    user_id: int,
    db: AsyncSession,
    course_id: str,
    title: str,
    description: str,
    link_url: str,
    due_at: datetime | None,
    max_points: float,
) -> dict:
    user = await _get_user(user_id, db)
    creds = _maybe_refresh(_build_credentials(user))
    service = build("classroom", "v1", credentials=creds, cache_discovery=False)

    body: dict = {
        "title": title,
        "description": description,
        "materials": [{"link": {"url": link_url, "title": "Open Problem"}}],
        "workType": "ASSIGNMENT",
        "state": "PUBLISHED",
        "maxPoints": max_points,
    }
    if due_at:
        body["dueDate"] = {"year": due_at.year, "month": due_at.month, "day": due_at.day}
        body["dueTime"] = {"hours": due_at.hour, "minutes": due_at.minute}

    result = service.courses().courseWork().create(courseId=course_id, body=body).execute()
    return result


async def post_grade(
    user_id: int,
    db: AsyncSession,
    course_id: str,
    coursework_id: str,
    student_google_id: str,
    grade: float,
) -> dict:
    user = await _get_user(user_id, db)
    creds = _maybe_refresh(_build_credentials(user))
    service = build("classroom", "v1", credentials=creds, cache_discovery=False)

    # Find student submission
    submissions_resp = service.courses().courseWork().studentSubmissions().list(
        courseId=course_id,
        courseWorkId=coursework_id,
        userId=student_google_id,
    ).execute()

    student_submissions = submissions_resp.get("studentSubmissions", [])
    if not student_submissions:
        raise ValueError(f"No student submission found for {student_google_id}")

    student_submission_id = student_submissions[0]["id"]

    # Patch grade
    patched = service.courses().courseWork().studentSubmissions().patch(
        courseId=course_id,
        courseWorkId=coursework_id,
        id=student_submission_id,
        updateMask="assignedGrade,draftGrade",
        body={"assignedGrade": grade, "draftGrade": grade},
    ).execute()

    # Return submission
    service.courses().courseWork().studentSubmissions().return_(
        courseId=course_id,
        courseWorkId=coursework_id,
        id=student_submission_id,
        body={},
    ).execute()

    return patched
