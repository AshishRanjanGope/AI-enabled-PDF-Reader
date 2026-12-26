from unittest.mock import AsyncMock

from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from app.api import chat
from app.database.session import AsyncSessionLocal
from app.main import app
from app.models.chat import Message
from app.rag.rag_engine import Citation, RAGResponse


async def test_document_chat_history(monkeypatch):
    answer = AsyncMock(return_value=RAGResponse(
        answer="An answer [Page 1]", citations=[Citation(page_number=1, snippet="Source", relevance=1)]
    ))
    monkeypatch.setattr(chat.rag_engine, "generate_answer", answer)
    monkeypatch.setattr(chat, "ensure_document_indexed", AsyncMock())
    monkeypatch.setattr(chat.vector_store, "search", AsyncMock(return_value=[]))

    def client():
        return AsyncClient(transport=ASGITransport(app=app), base_url="http://test")

    async with client() as owner, client() as other:
        for user in (owner, other):
            await user.post("/api/auth/demo")
        docs = (await owner.get("/api/documents")).json()
        base, unrelated = ["/api/documents/" + doc["id"] for doc in docs[:2]]
        threads = base + "/conversations"
        first = await owner.post(base + "/chat", json={"message": "First"})
        assert first.status_code == 200, first.text
        first_id = first.json()["conversation_id"]
        follow_up = {"message": "Follow up", "conversation_id": first_id}
        assert (await owner.post(base + "/chat", json=follow_up)).status_code == 200
        assert [m["content"] for m in answer.call_args.kwargs["conversation_history"]] == [
            "First", "An answer [Page 1]"
        ]
        second = await owner.post(base + "/chat", json={"message": "Second"})
        assert second.json()["conversation_id"] != first_id
        assert answer.call_args.kwargs["conversation_history"] == []
        history = (await owner.get(threads)).json()
        assert [row["title"] for row in history] == ["Second", "First"]
        assert len(history[1]["messages"]) == 4
        assert history[1]["messages"][1]["citations"][0]["page_number"] == 1
        assert (await other.get(threads)).status_code == 404
        assert (await other.delete(f"{threads}/{first_id}")).status_code == 404
        assert (await owner.post(unrelated + "/chat", json=follow_up)).status_code == 404
        assert (await owner.delete(f"{unrelated}/conversations/{first_id}")).status_code == 404
        assert (await owner.delete(f"{threads}/{first_id}")).status_code == 204
        assert (await owner.get(threads)).json() == [history[0]]
        assert (await owner.post(base + "/chat", json=follow_up)).status_code == 404
        async with AsyncSessionLocal() as db:
            assert not await db.scalar(select(Message).where(Message.conversation_id == first_id))
        for user in (owner, other):
            await user.post("/api/auth/logout")
