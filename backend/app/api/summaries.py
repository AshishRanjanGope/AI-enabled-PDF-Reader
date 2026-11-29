import logging
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.database.session import get_db
from app.models.document import Document, DocumentPage
from app.models.summary import Summary
from app.schemas.summary import SummaryRequest, SummaryResponse
from app.schemas.chat import ExplainRequest, ExplainResponse
from app.ai_services.summarizer import summarizer
from app.ai_services.explainer import explainer

logger = logging.getLogger(__name__)

router = APIRouter(tags=["AI Summarizer & Contextual Explainer"])

@router.post("/api/documents/{document_id}/summary", response_model=SummaryResponse)
async def generate_document_summary(
    document_id: str,
    payload: SummaryRequest,
    db: AsyncSession = Depends(get_db)
):
    # Fetch document
    doc_stmt = select(Document).where(Document.id == document_id)
    doc_res = await db.execute(doc_stmt)
    document = doc_res.scalar_one_or_none()
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")

    # Fetch pages
    pages_stmt = select(DocumentPage).where(DocumentPage.document_id == document_id).order_by(DocumentPage.page_number)
    pages_res = await db.execute(pages_stmt)
    pages = pages_res.scalars().all()

    pages_data = [
        {"page_number": p.page_number, "text": p.extracted_text or ""}
        for p in pages
    ]

    # Run summarizer
    summary_data = await summarizer.summarize(
        document_title=document.title or document.file_name,
        pages_data=pages_data,
        summary_type=payload.summary_type,
        page_number=payload.page_number
    )

    # Persist summary
    new_summary = Summary(
        document_id=document_id,
        summary_type=summary_data["summary_type"],
        page_number=summary_data.get("page_number"),
        title=summary_data.get("title"),
        content=summary_data["content"],
        key_points=summary_data.get("key_points"),
        formulas=summary_data.get("formulas")
    )
    db.add(new_summary)
    await db.commit()
    await db.refresh(new_summary)

    return new_summary

@router.get("/api/documents/{document_id}/summaries", response_model=List[SummaryResponse])
async def list_document_summaries(
    document_id: str,
    db: AsyncSession = Depends(get_db)
):
    stmt = select(Summary).where(Summary.document_id == document_id).order_by(Summary.created_at.desc())
    res = await db.execute(stmt)
    return res.scalars().all()

@router.post("/api/explain", response_model=ExplainResponse)
async def explain_concept(payload: ExplainRequest):
    if not payload.selected_text.strip():
        raise HTTPException(status_code=400, detail="selected_text cannot be empty")

    res = await explainer.explain(
        selected_text=payload.selected_text,
        context=payload.context,
        style=payload.style or "simple"
    )

    return ExplainResponse(
        explanation=res["explanation"],
        style=res["style"],
        concepts=res.get("concepts", []),
        formulas=res.get("formulas", [])
    )
