from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from authlib.integrations.httpx_client import AsyncOAuth2Client
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from datetime import datetime, timezone

from core.config import get_settings
from core.database import get_db
from core.security import create_access_token
from models.user import User
from schemas.user import UserOut

router = APIRouter(prefix="/auth", tags=["auth"])
settings = get_settings()


def _get_oauth_client() -> AsyncOAuth2Client:
    return AsyncOAuth2Client(
        client_id=settings.google_client_id,
        client_secret=settings.google_client_secret,
        redirect_uri=settings.google_redirect_uri,
        scope=" ".join(settings.google_scopes),
    )


@router.get("/google")
async def google_login():
    async with _get_oauth_client() as client:
        uri, state = client.create_authorization_url(
            "https://accounts.google.com/o/oauth2/v2/auth",
            access_type="offline",
            prompt="consent",
        )
    response = RedirectResponse(uri)
    response.set_cookie("oauth_state", state, httponly=True, samesite="lax", max_age=600)
    return response


@router.get("/callback")
async def google_callback(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    state = request.cookies.get("oauth_state")
    code = request.query_params.get("code")
    if not code:
        raise HTTPException(status_code=400, detail="Missing authorization code")

    async with _get_oauth_client() as client:
        token = await client.fetch_token(
            "https://oauth2.googleapis.com/token",
            code=code,
            state=state,
        )
        userinfo_resp = await client.get("https://www.googleapis.com/oauth2/v3/userinfo")
    userinfo = userinfo_resp.json()

    google_id = userinfo["sub"]
    result = await db.execute(select(User).where(User.google_id == google_id))
    user = result.scalar_one_or_none()

    expires_at = None
    if token.get("expires_at"):
        expires_at = datetime.fromtimestamp(token["expires_at"], tz=timezone.utc)

    if user is None:
        user = User(
            google_id=google_id,
            email=userinfo["email"],
            name=userinfo.get("name", ""),
            avatar_url=userinfo.get("picture"),
            google_access_token=token.get("access_token"),
            google_refresh_token=token.get("refresh_token"),
            token_expiry=expires_at,
        )
        db.add(user)
    else:
        user.google_access_token = token.get("access_token")
        if token.get("refresh_token"):
            user.google_refresh_token = token.get("refresh_token")
        user.token_expiry = expires_at
        user.name = userinfo.get("name", user.name)
        user.avatar_url = userinfo.get("picture", user.avatar_url)

    await db.commit()
    await db.refresh(user)

    access_token = create_access_token({"sub": str(user.id)})
    redirect = RedirectResponse(url=settings.frontend_url)
    redirect.set_cookie(
        "access_token",
        access_token,
        httponly=True,
        samesite="strict",
        max_age=60 * 60 * 24 * 7,
        secure=not settings.debug,
    )
    redirect.delete_cookie("oauth_state")
    return redirect


@router.delete("/logout")
async def logout(response: Response):
    response.delete_cookie("access_token")
    return {"ok": True}


@router.get("/me", response_model=UserOut)
async def get_me(
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    from core.security import get_current_user_id
    user_id = get_current_user_id(request.cookies.get("access_token"))
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user
