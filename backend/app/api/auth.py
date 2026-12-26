import hashlib
import re
import secrets
import time
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.database.session import get_db
from app.demo import DEMO_MARKER, DEMO_SECONDS, create_demo, revoke_session
from app.models.account import Account, LoginSession
from app.models.annotation import Annotation, Bookmark
from app.models.document import Document
from app.models.question import DetectedQuestion

router = APIRouter(prefix="/api/auth", tags=["Account"])
COOKIE = "smartpdf_session"
LIFETIME = 12 * 60 * 60


class Credentials(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(min_length=12, max_length=256)


class Folder(BaseModel):
    id: str
    name: str
    parent: str


class Library(BaseModel):
    folders: list[Folder]
    locations: dict[str, str]
    names: dict[str, str]
    current: str
    sort: Literal["name", "date", "size", "pages"] = "name"
    descending: bool = False
    view: Literal["small", "names", "large", "details"]


def hash_password(password: str, salt: str, rounds: int = 600_000) -> str:
    key = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), rounds)
    return f"pbkdf2_sha256${rounds}${salt}${key.hex()}"


def session_digest(request: Request) -> str:
    return hashlib.sha256(request.cookies.get(COOKIE, "").encode()).hexdigest()


async def current_account(request: Request, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(Account, LoginSession.expires).join(LoginSession).where(
            LoginSession.digest == session_digest(request),
            LoginSession.expires > int(time.time()),
        )
    )
    account, expires = result.one_or_none() or (None, None)
    expected = request.headers.get("x-reader-account")
    if not account or (expected and expected != account.id):
        raise HTTPException(401, "Please sign in again.")
    request.state.session_expires = expires
    return account


async def require_owner(request: Request, account: Account = Depends(current_account),
                        db: AsyncSession = Depends(get_db)):
    # Child endpoints only carry a resource ID. Resolve it through its parent PDF.
    params = request.path_params
    if not params:
        return
    query = select(Document.id).where(Document.user_id == account.id)
    if "document_id" in params:
        query = query.where(Document.id == params["document_id"])
    else:
        for key, model in (("annotation_id", Annotation), ("bookmark_id", Bookmark),
                           ("question_id", DetectedQuestion)):
            if key in params:
                query = query.join(model).where(model.id == params[key])
                break
        else:
            raise HTTPException(403, "Unknown resource")
    if not await db.scalar(query):
        raise HTTPException(404, "Document not found")


def profile(account: Account):
    demo = account.password_hash == DEMO_MARKER
    return {"id": account.id, "email": "Demo" if demo else account.email,
            "demo": demo, "library": account.library}


async def start_session(account, request, response, db):
    token = secrets.token_urlsafe(32)
    now = int(time.time())
    lifetime = DEMO_SECONDS if account.password_hash == DEMO_MARKER else LIFETIME
    await revoke_session(db, session_digest(request))
    db.add(LoginSession(digest=hashlib.sha256(token.encode()).hexdigest(),
                        account_id=account.id, expires=now + lifetime))
    await db.commit()
    changed = getattr(request.app.state, "sessions_changed", None)
    if changed is not None:
        changed.set()
    response.set_cookie(COOKIE, token, max_age=lifetime, httponly=True, samesite="strict",
                        secure=settings.ENVIRONMENT != "development" or request.url.scheme == "https")
    return profile(account)


@router.post("/demo", status_code=201)
async def demo(request: Request, response: Response, db: AsyncSession = Depends(get_db)):
    account = await create_demo(db)
    return await start_session(account, request, response, db)


@router.post("/register", status_code=201)
async def register(data: Credentials, request: Request, response: Response, db: AsyncSession = Depends(get_db)):
    email = data.email.strip().casefold()
    if not re.fullmatch(r"[^@\s]+@[^@\s.]+(?:\.[^@\s.]+)+", email) or len(email) > 254:
        raise HTTPException(400, "Enter a valid email address.")
    password_hash = await run_in_threadpool(hash_password, data.password, secrets.token_hex(16))
    account = Account(email=email, password_hash=password_hash)
    db.add(account)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(409, "This address is already registered. Try signing in.")
    return await start_session(account, request, response, db)


@router.post("/login")
async def login(data: Credentials, request: Request, response: Response, db: AsyncSession = Depends(get_db)):
    account = await db.scalar(select(Account).where(
        Account.email == data.email.strip().casefold(), Account.password_hash != DEMO_MARKER
    ))
    # Perform the same expensive operation even when the address is unknown.
    if account:
        _, rounds, salt, _ = account.password_hash.split("$")
    else:
        rounds, salt = 600_000, secrets.token_hex(16)
    candidate = await run_in_threadpool(hash_password, data.password, salt, int(rounds))
    if not account or not secrets.compare_digest(candidate, account.password_hash):
        raise HTTPException(401, "Incorrect email or password.")
    return await start_session(account, request, response, db)


@router.get("/me")
async def me(request: Request, account: Account = Depends(current_account)):
    return {**profile(account), "remainingSeconds": request.state.session_expires - int(time.time())}


@router.put("/library", status_code=204)
async def save_library(data: Library, account: Account = Depends(current_account),
                       db: AsyncSession = Depends(get_db)):
    account.library = data.model_dump(exclude_unset=True)
    await db.commit()


@router.post("/logout", status_code=204)
async def logout(request: Request, response: Response, db: AsyncSession = Depends(get_db)):
    await revoke_session(db, session_digest(request))
    await db.commit()
    response.delete_cookie(COOKIE, httponly=True, samesite="strict")
