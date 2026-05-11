import re
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from core.database import get_db
from core.security import get_current_user_id
from models.user import User, UserRole
from models.problem import Problem, TestCase
from schemas.problem import ProblemCreate, ProblemUpdate, ProblemOut, TestCaseCreate, TestCaseOut

router = APIRouter(prefix="/problems", tags=["problems"])


def _slugify(title: str) -> str:
    slug = re.sub(r"[^\w\s-]", "", title.lower())
    slug = re.sub(r"[\s_-]+", "-", slug).strip("-")
    return slug


async def _get_user(user_id: int, db: AsyncSession) -> User:
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user


async def _require_teacher(user_id: int, db: AsyncSession) -> User:
    user = await _get_user(user_id, db)
    if user.role not in (UserRole.teacher, UserRole.admin):
        raise HTTPException(status_code=403, detail="Teacher role required")
    return user


@router.get("", response_model=list[ProblemOut])
async def list_problems(
    page: int = 1,
    page_size: int = 20,
    db: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    user = await _get_user(user_id, db)
    query = select(Problem)
    if user.role not in (UserRole.teacher, UserRole.admin):
        query = query.where(Problem.is_published == True)
    query = query.offset((page - 1) * page_size).limit(page_size)
    result = await db.execute(query)
    return result.scalars().all()


@router.post("", response_model=ProblemOut, status_code=status.HTTP_201_CREATED)
async def create_problem(
    body: ProblemCreate,
    db: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    await _require_teacher(user_id, db)
    base_slug = _slugify(body.title)
    slug = base_slug
    counter = 1
    while True:
        existing = await db.execute(select(Problem).where(Problem.slug == slug))
        if not existing.scalar_one_or_none():
            break
        slug = f"{base_slug}-{counter}"
        counter += 1

    problem = Problem(**body.model_dump(), slug=slug, author_id=user_id)
    db.add(problem)
    await db.commit()
    await db.refresh(problem)
    return problem


@router.get("/{slug}", response_model=ProblemOut)
async def get_problem(
    slug: str,
    db: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    result = await db.execute(select(Problem).where(Problem.slug == slug))
    problem = result.scalar_one_or_none()
    if not problem:
        raise HTTPException(status_code=404, detail="Problem not found")
    user = await _get_user(user_id, db)
    if not problem.is_published and user.role not in (UserRole.teacher, UserRole.admin):
        raise HTTPException(status_code=403, detail="Problem not published")
    return problem


@router.patch("/{slug}", response_model=ProblemOut)
async def update_problem(
    slug: str,
    body: ProblemUpdate,
    db: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    user = await _require_teacher(user_id, db)
    result = await db.execute(select(Problem).where(Problem.slug == slug))
    problem = result.scalar_one_or_none()
    if not problem:
        raise HTTPException(status_code=404, detail="Problem not found")
    if problem.author_id != user_id and user.role != UserRole.admin:
        raise HTTPException(status_code=403, detail="Not the problem owner")

    for field, value in body.model_dump(exclude_none=True).items():
        setattr(problem, field, value)

    await db.commit()
    await db.refresh(problem)
    return problem


@router.post("/{slug}/testcases", response_model=TestCaseOut, status_code=201)
async def add_test_case(
    slug: str,
    body: TestCaseCreate,
    db: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    await _require_teacher(user_id, db)
    result = await db.execute(select(Problem).where(Problem.slug == slug))
    problem = result.scalar_one_or_none()
    if not problem:
        raise HTTPException(status_code=404, detail="Problem not found")

    tc = TestCase(**body.model_dump(), problem_id=problem.id)
    db.add(tc)
    await db.commit()
    await db.refresh(tc)
    return tc


@router.get("/{slug}/testcases", response_model=list[TestCaseOut])
async def list_test_cases(
    slug: str,
    db: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    user = await _get_user(user_id, db)
    result = await db.execute(select(Problem).where(Problem.slug == slug))
    problem = result.scalar_one_or_none()
    if not problem:
        raise HTTPException(status_code=404, detail="Problem not found")

    query = select(TestCase).where(TestCase.problem_id == problem.id)
    if user.role not in (UserRole.teacher, UserRole.admin):
        query = query.where(TestCase.is_sample == True)

    tc_result = await db.execute(query.order_by(TestCase.ordinal))
    return tc_result.scalars().all()
