from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from core.database import get_db
from core.security import get_current_user_id
from models.user import User, UserRole
from models.problem import Problem
from models.assignment import Assignment
from schemas.assignment import AssignmentCreate, AssignmentOut
from services import classroom as classroom_svc

router = APIRouter(prefix="/classroom", tags=["classroom"])


async def _require_teacher(user_id: int, db: AsyncSession) -> User:
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user or user.role not in (UserRole.teacher, UserRole.admin):
        raise HTTPException(status_code=403, detail="Teacher role required")
    return user


@router.get("/courses")
async def list_courses(
    db: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    await _require_teacher(user_id, db)
    try:
        courses = await classroom_svc.list_courses(user_id, db)
        return courses
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Classroom API error: {e}")


@router.post("/assignments", response_model=AssignmentOut, status_code=status.HTTP_201_CREATED)
async def create_assignment(
    body: AssignmentCreate,
    db: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    from core.config import get_settings
    settings = get_settings()

    await _require_teacher(user_id, db)

    result = await db.execute(select(Problem).where(Problem.id == body.problem_id))
    problem = result.scalar_one_or_none()
    if not problem:
        raise HTTPException(status_code=404, detail="Problem not found")

    problem_url = f"{settings.frontend_url}/problems/{problem.slug}"

    try:
        coursework = await classroom_svc.create_coursework(
            user_id=user_id,
            db=db,
            course_id=body.classroom_course_id,
            title=problem.title,
            description=f"Solve the coding problem: {problem.title}",
            link_url=problem_url,
            due_at=body.due_at,
            max_points=body.max_score,
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Failed to create Classroom assignment: {e}")

    assignment = Assignment(
        problem_id=body.problem_id,
        classroom_course_id=body.classroom_course_id,
        classroom_coursework_id=coursework.get("id"),
        classroom_course_name=body.classroom_course_name,
        due_at=body.due_at,
        max_score=body.max_score,
        partial_credit=body.partial_credit,
        created_by=user_id,
    )
    db.add(assignment)
    await db.commit()
    await db.refresh(assignment)
    return assignment


@router.get("/assignments", response_model=list[AssignmentOut])
async def list_assignments(
    db: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    await _require_teacher(user_id, db)
    result = await db.execute(
        select(Assignment).where(Assignment.created_by == user_id).order_by(Assignment.created_at.desc())
    )
    return result.scalars().all()
