from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete
from sqlalchemy.orm import selectinload
from app.database.session import get_db
from app.models.document import Document, DocumentPage, DocumentElement
from app.models.question import DetectedQuestion, Solution
from app.schemas.question import QuestionResponse, QuestionUpdate
from app.document_processing.question_detector import question_detector
import logging

logger = logging.getLogger(__name__)

router = APIRouter(tags=["Question Detection"])

@router.post("/api/documents/{document_id}/detect-questions", response_model=List[QuestionResponse])
async def detect_questions(document_id: str, db: AsyncSession = Depends(get_db)):
    # 1. Fetch document and pages
    doc_stmt = select(Document).where(Document.id == document_id)
    doc_res = await db.execute(doc_stmt)
    document = doc_res.scalar_one_or_none()
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")

    pages_stmt = select(DocumentPage).where(DocumentPage.document_id == document_id).order_by(DocumentPage.page_number)
    pages_res = await db.execute(pages_stmt)
    pages = pages_res.scalars().all()

    # 2. Build structured pages data with elements
    pages_data = []
    for p in pages:
        elem_stmt = select(DocumentElement).where(DocumentElement.page_id == p.id)
        elem_res = await db.execute(elem_stmt)
        elements = elem_res.scalars().all()
        blocks = [{"text": e.content, "bbox": e.bounding_box} for e in elements]
        pages_data.append({
            "page_number": p.page_number,
            "text": p.extracted_text or "",
            "blocks": blocks
        })

    # 3. Run question detection
    detected_items = await question_detector.detect_questions_llm(pages_data)

    # 4. Clear existing questions for clean re-detection
    await db.execute(delete(DetectedQuestion).where(DetectedQuestion.document_id == document_id))

    # 5. Insert detected questions into database
    created_questions = []
    for item in detected_items:
        q = DetectedQuestion(
            document_id=document_id,
            question_number=item.question_number,
            question_text=item.question_text,
            question_type=item.question_type,
            page_number=item.page_number,
            bounding_box=item.bounding_box,
            confidence=item.confidence
        )
        db.add(q)
        created_questions.append(q)

    await db.commit()

    # Query back with relationships
    q_stmt = select(DetectedQuestion).where(
        DetectedQuestion.document_id == document_id
    ).options(selectinload(DetectedQuestion.solutions)).order_by(DetectedQuestion.page_number, DetectedQuestion.question_number)
    
    final_res = await db.execute(q_stmt)
    return final_res.scalars().all()

@router.get("/api/documents/{document_id}/questions", response_model=List[QuestionResponse])
async def list_questions(document_id: str, db: AsyncSession = Depends(get_db)):
    stmt = select(DetectedQuestion).where(
        DetectedQuestion.document_id == document_id
    ).options(selectinload(DetectedQuestion.solutions)).order_by(DetectedQuestion.page_number, DetectedQuestion.question_number)
    
    result = await db.execute(stmt)
    return result.scalars().all()

@router.patch("/api/questions/{question_id}", response_model=QuestionResponse)
async def update_question(
    question_id: str,
    payload: QuestionUpdate,
    db: AsyncSession = Depends(get_db)
):
    stmt = select(DetectedQuestion).where(
        DetectedQuestion.id == question_id
    ).options(selectinload(DetectedQuestion.solutions))
    
    res = await db.execute(stmt)
    question = res.scalar_one_or_none()
    if not question:
        raise HTTPException(status_code=404, detail="Question not found")

    if payload.question_text is not None:
        question.question_text = payload.question_text
    if payload.question_type is not None:
        question.question_type = payload.question_type
    if payload.question_number is not None:
        question.question_number = payload.question_number

    await db.commit()
    await db.refresh(question)
    return question

@router.delete("/api/questions/{question_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_question(question_id: str, db: AsyncSession = Depends(get_db)):
    stmt = select(DetectedQuestion).where(DetectedQuestion.id == question_id)
    res = await db.execute(stmt)
    question = res.scalar_one_or_none()
    if not question:
        raise HTTPException(status_code=404, detail="Question not found")

    await db.delete(question)
    await db.commit()
    return None
