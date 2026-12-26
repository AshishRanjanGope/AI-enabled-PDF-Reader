import logging
from typing import List, Dict, Any, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from sqlalchemy.orm import selectinload

from app.api.auth import current_account
from app.models.account import Account
from app.models.chat import Conversation, Message

from app.database.session import get_db
from app.models.document import Document, DocumentPage, DocumentChunk
from app.schemas.chat import ChatRequest, ChatResponse, ChatCitation, ConversationResponse
from app.rag.chunker import chunker
from app.rag.vector_store import vector_store
from app.rag.rag_engine import rag_engine

logger = logging.getLogger(__name__)

router = APIRouter(tags=["RAG & Chatbot"])

async def ensure_document_indexed(document_id: str, db: AsyncSession) -> int:
    """Helper to ensure document chunks are indexed before search."""
    chunk_count_stmt = select(func.count(DocumentChunk.id)).where(DocumentChunk.document_id == document_id)
    count_res = await db.execute(chunk_count_stmt)
    existing_count = count_res.scalar() or 0

    if existing_count > 0:
        return existing_count

    # Fetch pages
    pages_stmt = select(DocumentPage).where(DocumentPage.document_id == document_id).order_by(DocumentPage.page_number)
    pages_res = await db.execute(pages_stmt)
    pages = pages_res.scalars().all()

    # If document has empty or minimal digital text (scanned or handwritten notes),
    # automatically transcribe via OCR so AI can understand and answer questions!
    total_chars = sum(len((p.extracted_text or "").strip()) for p in pages)
    if total_chars < 30 and pages:
        from app.storage.file_storage import storage_service
        from app.document_processing.page_renderer import page_renderer
        from app.document_processing.ocr_engine import ocr_engine

        doc_stmt = select(Document).where(Document.id == document_id)
        doc_res = await db.execute(doc_stmt)
        doc = doc_res.scalar_one_or_none()
        if doc:
            file_path = storage_service.get_file_path(doc.storage_path)
            for page in pages:
                if file_path.exists():
                    try:
                        img_path = page_renderer.render_page_image(str(file_path), page.page_number, dpi=180)
                        ocr_res = await ocr_engine.run_ocr_on_image(img_path)
                        page.extracted_text = ocr_res.text
                        page.extraction_method = f"ocr_{ocr_res.provider}"
                        page.ocr_confidence = ocr_res.confidence
                        page.original_page_image_path = img_path
                        page.processing_status = "completed"
                    except Exception as e:
                        logger.warning(f"Auto-OCR on page {page.page_number} failed: {e}")
            doc.ocr_status = "completed"
            await db.commit()

    pages_data = [{"page_number": p.page_number, "text": p.extracted_text or ""} for p in pages]
    chunks = chunker.chunk_document(pages_data)

    if chunks:
        indexed_count = await vector_store.index_chunks(db, document_id, chunks)
        return indexed_count
    return 0

@router.post("/api/documents/{document_id}/index")
async def index_document(document_id: str, db: AsyncSession = Depends(get_db)):
    doc_stmt = select(Document).where(Document.id == document_id)
    doc_res = await db.execute(doc_stmt)
    doc = doc_res.scalar_one_or_none()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    pages_stmt = select(DocumentPage).where(DocumentPage.document_id == document_id).order_by(DocumentPage.page_number)
    pages_res = await db.execute(pages_stmt)
    pages = pages_res.scalars().all()

    pages_data = [{"page_number": p.page_number, "text": p.extracted_text or ""} for p in pages]
    chunks = chunker.chunk_document(pages_data)
    indexed_count = await vector_store.index_chunks(db, document_id, chunks)

    return {
        "document_id": document_id,
        "chunks_indexed": indexed_count,
        "message": f"Successfully indexed {indexed_count} chunks for RAG."
    }

@router.get("/api/documents/{document_id}/index-status")
async def get_index_status(document_id: str, db: AsyncSession = Depends(get_db)):
    count_stmt = select(func.count(DocumentChunk.id)).where(DocumentChunk.document_id == document_id)
    res = await db.execute(count_stmt)
    chunk_count = res.scalar() or 0
    return {
        "document_id": document_id,
        "is_indexed": chunk_count > 0,
        "chunk_count": chunk_count
    }

def conversations_for(document_id: str, user_id: str):
    return select(Conversation).where(
        Conversation.document_id == document_id, Conversation.user_id == user_id
    )


@router.get("/api/documents/{document_id}/conversations", response_model=List[ConversationResponse])
async def list_conversations(document_id: str, account: Account = Depends(current_account),
                             db: AsyncSession = Depends(get_db)):
    stmt = conversations_for(document_id, account.id).options(
        selectinload(Conversation.messages)
    ).order_by(Conversation.created_at.desc())
    return (await db.scalars(stmt)).all()


@router.delete("/api/documents/{document_id}/conversations/{conversation_id}", status_code=204)
async def clear_conversation(document_id: str, conversation_id: str,
                             account: Account = Depends(current_account), db: AsyncSession = Depends(get_db)):
    chat = await db.scalar(conversations_for(document_id, account.id).where(Conversation.id == conversation_id))
    if not chat:
        raise HTTPException(404, "Chat not found")
    await db.delete(chat)
    await db.commit()


@router.post("/api/documents/{document_id}/chat", response_model=ChatResponse)
async def chat_with_document(
    document_id: str,
    payload: ChatRequest,
    account: Account = Depends(current_account),
    db: AsyncSession = Depends(get_db)
):
    doc_stmt = select(Document).where(Document.id == document_id)
    doc_res = await db.execute(doc_stmt)
    doc = doc_res.scalar_one_or_none()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    chat = None
    history = []
    if payload.conversation_id is not None:
        chat = await db.scalar(conversations_for(document_id, account.id).where(
            Conversation.id == payload.conversation_id
        ))
        if not chat:
            raise HTTPException(404, "Chat not found")
        recent = await db.scalars(select(Message).where(
            Message.conversation_id == chat.id
        ).order_by(Message.created_at.desc()).limit(4))
        history = [{"role": row.role, "content": row.content} for row in reversed(recent.all())]

    # Ensure document is indexed
    await ensure_document_indexed(document_id, db)

    # Search relevant chunks
    search_results = await vector_store.search(db, document_id, payload.message, top_k=4)

    # Generate answer with citations
    rag_res = await rag_engine.generate_answer(
        query=payload.message,
        search_results=search_results,
        conversation_history=history
    )

    citations_list = [
        ChatCitation(
            page_number=c.page_number,
            snippet=c.snippet,
            relevance=c.relevance,
            section_title=c.section_title
        )
        for c in rag_res.citations
    ]

    # Create the thread on the first completed turn so blank chats never accumulate.
    if chat is None:
        chat = Conversation(document_id=document_id, user_id=account.id,
                            title=" ".join(payload.message.split())[:72])
        db.add(chat)
        await db.flush()
    db.add(Message(conversation_id=chat.id, role="user", content=payload.message))
    await db.flush()
    db.add(Message(conversation_id=chat.id, role="assistant", content=rag_res.answer,
                   citations=[citation.model_dump() for citation in citations_list]))
    await db.commit()

    return ChatResponse(
        conversation_id=chat.id,
        answer=rag_res.answer,
        citations=citations_list,
        grounded=rag_res.grounded
    )

@router.get("/api/documents/{document_id}/chunks")
async def list_chunks(document_id: str, db: AsyncSession = Depends(get_db)):
    stmt = select(DocumentChunk).where(DocumentChunk.document_id == document_id).order_by(DocumentChunk.page_number)
    res = await db.execute(stmt)
    chunks = res.scalars().all()
    return [
        {
            "id": c.id,
            "page_number": c.page_number,
            "section_title": c.section_title,
            "content": c.content,
            "metadata": c.extra_metadata
        }
        for c in chunks
    ]
