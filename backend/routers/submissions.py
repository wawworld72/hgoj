import json
import asyncio
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from redis.asyncio import Redis

from core.database import get_db
from core.security import get_current_user_id
from core.config import get_settings
from models.submission import Submission, SubmissionStatus
from schemas.submission import SubmissionCreate, SubmissionOut

router = APIRouter(prefix="/submissions", tags=["submissions"])
settings = get_settings()


async def get_redis() -> Redis:
    return Redis.from_url(settings.redis_url, decode_responses=True)


@router.post("", response_model=SubmissionOut, status_code=status.HTTP_201_CREATED)
async def create_submission(
    body: SubmissionCreate,
    db: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    submission = Submission(
        problem_id=body.problem_id,
        assignment_id=body.assignment_id,
        user_id=user_id,
        language=body.language,
        source_code=body.source_code,
        status=SubmissionStatus.queued,
    )
    db.add(submission)
    await db.commit()
    await db.refresh(submission)

    redis = await get_redis()
    await redis.lpush("judge_queue", str(submission.id))
    await redis.aclose()

    return submission


@router.get("/{submission_id}", response_model=SubmissionOut)
async def get_submission(
    submission_id: int,
    db: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    result = await db.execute(select(Submission).where(Submission.id == submission_id))
    submission = result.scalar_one_or_none()
    if not submission:
        raise HTTPException(status_code=404, detail="Submission not found")
    if submission.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    return submission


@router.get("/{submission_id}/stream")
async def stream_submission(
    submission_id: int,
    db: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    result = await db.execute(select(Submission).where(Submission.id == submission_id))
    submission = result.scalar_one_or_none()
    if not submission:
        raise HTTPException(status_code=404, detail="Submission not found")
    if submission.user_id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")

    async def event_stream():
        redis = await get_redis()
        pubsub = redis.pubsub()
        channel = f"submission:{submission_id}"
        await pubsub.subscribe(channel)

        try:
            # Send current state immediately
            yield f"data: {json.dumps({'status': submission.status})}\n\n"

            terminal_statuses = {
                SubmissionStatus.accepted, SubmissionStatus.wrong_answer,
                SubmissionStatus.time_limit_exceeded, SubmissionStatus.memory_limit_exceeded,
                SubmissionStatus.runtime_error, SubmissionStatus.compile_error,
            }
            if submission.status in terminal_statuses:
                return

            # Poll for updates
            timeout = 120  # 2 minute max stream
            elapsed = 0
            while elapsed < timeout:
                message = await pubsub.get_message(timeout=1.0)
                if message and message["type"] == "message":
                    data = json.loads(message["data"])
                    yield f"data: {json.dumps(data)}\n\n"
                    if data.get("status") in [s.value for s in terminal_statuses]:
                        break
                elapsed += 1
                await asyncio.sleep(0)
        finally:
            await pubsub.unsubscribe(channel)
            await redis.aclose()

    return StreamingResponse(event_stream(), media_type="text/event-stream")


@router.get("", response_model=list[SubmissionOut])
async def list_submissions(
    problem_id: int | None = None,
    page: int = 1,
    page_size: int = 20,
    db: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    query = select(Submission).where(Submission.user_id == user_id)
    if problem_id:
        query = query.where(Submission.problem_id == problem_id)
    query = query.order_by(Submission.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    result = await db.execute(query)
    return result.scalars().all()
