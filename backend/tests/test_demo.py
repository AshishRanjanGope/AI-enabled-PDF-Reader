import pymupdf
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select, update

from app.database.session import AsyncSessionLocal
from app.demo import purge_expired
from app.main import app
from app.models.account import Account, LoginSession
from app.models.annotation import Annotation
from app.models.document import Document, DocumentPage
from app.storage.file_storage import storage_service
from conftest import signed_in_client


def visitor():
    return AsyncClient(transport=ASGITransport(app=app), base_url="http://test")


async def test_demo_isolation_and_logout():
    async with visitor() as a, visitor() as b, signed_in_client() as member:
        first = await a.post("/api/auth/demo")
        assert first.status_code == 201 and first.json()["demo"]
        assert 3500 < (await a.get("/api/auth/me")).json()["remainingSeconds"] <= 3600
        second = await b.post("/api/auth/demo")
        assert second.json()["id"] != first.json()["id"]
        samples = (await a.get("/api/documents")).json()
        assert len(samples) == 3
        assert (await b.get("/api/documents/" + samples[0]["id"] + "/file")).status_code == 404
        with pymupdf.open() as pdf:
            pdf.new_page()
            result = await a.post("/api/documents/upload", files={"file": ("notes.pdf", pdf.tobytes())})
        assert result.json()["title"] == "notes"
        doc_id = result.json()["id"]
        url = "/api/documents/" + doc_id
        assert (await a.get(url + "/file")).status_code == 200
        assert (await b.get(url)).status_code == 404
        assert (await member.get(url)).status_code == 404
        note = await a.post(url + "/annotations", json={"page_number": 1, "annotation_type": "note"})
        assert note.status_code == 201
        assert (await a.post("/api/auth/logout")).status_code == 204
        assert (await a.get(url)).status_code == 401
        async with AsyncSessionLocal() as db:
            assert not await db.get(Account, first.json()["id"])
            assert not await db.get(Document, doc_id)
            assert not await db.scalar(select(DocumentPage).where(DocumentPage.document_id == doc_id))
            assert not await db.get(Annotation, note.json()["id"])
        assert not (storage_service.uploads / f"{doc_id}.pdf").exists()
        assert len((await b.get("/api/documents")).json()) == 3
        assert not (await member.get("/api/auth/me")).json()["demo"]


async def test_abandoned_demo_expires():
    async with visitor() as guest, signed_in_client() as member:
        result = await guest.post("/api/auth/demo")
        owner = result.json()["id"]
        doc = (await guest.get("/api/documents")).json()[0]["id"]
        file = storage_service.uploads / f"{doc}.pdf"
        assert file.exists()
        async with AsyncSessionLocal() as db:
            await db.execute(update(LoginSession).where(LoginSession.account_id == owner).values(expires=1))
            await db.commit()
        assert (await guest.get("/api/documents")).status_code == 401
        await purge_expired()
        assert not file.exists()
        async with AsyncSessionLocal() as db:
            assert not await db.get(Account, owner)
        assert (await member.get("/api/auth/me")).status_code == 200
