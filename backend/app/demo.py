"""Demo sessions own private copies of samples and any files the visitor uploads."""
import asyncio
import logging
import time
from pathlib import Path
from uuid import uuid4

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.session import AsyncSessionLocal
from app.document_processing.import_pdf import import_pdf
from app.models.account import Account, LoginSession
from app.models.document import Document
from app.storage.file_storage import storage_service

logger = logging.getLogger(__name__)
DEMO_SECONDS = 3600
SAMPLES = Path(__file__).resolve().parent / "samples"
# Not a valid password hash. No registration or profile update can set this value.
DEMO_MARKER = "!temporary-demo"


async def create_demo(db: AsyncSession) -> Account:
    account = Account(
        email=f"guest-{uuid4().hex}", password_hash=DEMO_MARKER,
        library={"folders": [{"id": str(uuid4()), "name": "Study folder", "parent": ""}]},
    )
    db.add(account)
    await db.flush()
    copies = []
    try:
        for path in sorted(SAMPLES.glob("*.pdf")):
            doc = await import_pdf(db, account.id, path.name, path.read_bytes())
            copies.append((doc.id, doc.storage_path))
        if not copies:
            raise RuntimeError("Demo PDFs are missing")
        return account
    except Exception:
        for doc_id, path in copies:
            storage_service.delete_document_files(doc_id, path)
        raise


async def remove_demo(db: AsyncSession, account: Account):
    if account.password_hash != DEMO_MARKER:
        return
    documents = await db.scalars(select(Document).where(Document.user_id == account.id))
    for doc in documents.all():
        storage_service.delete_document_files(doc.id, doc.storage_path)
        await db.delete(doc)  # ORM cascades include notes, pages, summaries and bookmarks.
    await db.execute(delete(LoginSession).where(LoginSession.account_id == account.id))
    await db.delete(account)


async def revoke_session(db: AsyncSession, digest: str):
    account = await db.scalar(select(Account).join(LoginSession).where(LoginSession.digest == digest))
    if account and account.password_hash == DEMO_MARKER:
        await remove_demo(db, account)
    else:
        await db.execute(delete(LoginSession).where(LoginSession.digest == digest))


async def purge_expired():
    now = int(time.time())
    async with AsyncSessionLocal() as db:
        active = select(LoginSession.account_id).where(LoginSession.expires > now)
        expired = await db.scalars(select(Account).where(
            Account.password_hash == DEMO_MARKER, Account.id.not_in(active)
        ))
        for account in expired.all():
            await remove_demo(db, account)
            await db.commit()
        await db.execute(delete(LoginSession).where(LoginSession.expires <= now))
        await db.commit()


async def cleanup_loop(sessions_changed: asyncio.Event):
    # One Render worker. Sleep until the next expiry instead of keeping Neon awake.
    while True:
        sessions_changed.clear()
        try:
            await purge_expired()
            async with AsyncSessionLocal() as db:
                next_expiry = await db.scalar(select(func.min(LoginSession.expires)))
            timeout = max(1, next_expiry - time.time()) if next_expiry is not None else None
            try:
                await asyncio.wait_for(sessions_changed.wait(), timeout=timeout)
            except asyncio.TimeoutError:
                pass
        except Exception:
            logger.exception("Failed to clean up expired sessions, retrying in one minute")
            await asyncio.sleep(60)
