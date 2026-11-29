from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete
from sqlalchemy.orm import selectinload
from app.database.session import get_db
from app.models.document import Document, DocumentPage, DocumentElement
from app.models.question import DetectedQuestion, Solution
from app.schemas.question import QuestionResponse, QuestionUpdate, QuestionSolveRequest, SolutionResponse
from app.document_processing.question_detector import question_detector
from app.ai_services.question_solver import QuestionSolver
import logging

logger = logging.getLogger(__name__)

router = APIRouter(tags=["Question Detection & Solving"])
question_solver = QuestionSolver()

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

@router.post("/api/questions/{question_id}/solve", response_model=QuestionResponse)
async def solve_single_question(
    question_id: str,
    payload: QuestionSolveRequest,
    db: AsyncSession = Depends(get_db)
):
    stmt = select(DetectedQuestion).where(
        DetectedQuestion.id == question_id
    ).options(selectinload(DetectedQuestion.solutions))
    
    res = await db.execute(stmt)
    question = res.scalar_one_or_none()
    if not question:
        raise HTTPException(status_code=404, detail="Question not found")

    # Fetch page context if available
    context = None
    page_stmt = select(DocumentPage).where(
        DocumentPage.document_id == question.document_id,
        DocumentPage.page_number == question.page_number
    )
    page_res = await db.execute(page_stmt)
    page_obj = page_res.scalar_one_or_none()
    if page_obj and page_obj.extracted_text:
        context = page_obj.extracted_text

    # Run solver
    style = payload.explanation_style or "exam_oriented"
    solution_data = await question_solver.solve_question(
        question_text=question.question_text,
        question_type=question.question_type,
        style=style,
        context=context
    )

    # Save or update solution in DB
    existing_sol = None
    for s in question.solutions:
        if s.explanation_style == style:
            existing_sol = s
            break

    if existing_sol:
        existing_sol.answer_content = solution_data["answer_content"]
        existing_sol.sympy_verification = solution_data.get("sympy_verification")
        existing_sol.status = "completed"
    else:
        new_sol = Solution(
            question_id=question.id,
            explanation_style=style,
            answer_content=solution_data["answer_content"],
            sympy_verification=solution_data.get("sympy_verification"),
            status="completed"
        )
        db.add(new_sol)

    await db.commit()
    db.expire_all()

    # Reload question with solutions
    reload_res = await db.execute(
        select(DetectedQuestion).where(
            DetectedQuestion.id == question_id
        ).options(selectinload(DetectedQuestion.solutions))
    )
    return reload_res.scalar_one()

@router.post("/api/documents/{document_id}/solve-all", response_model=List[QuestionResponse])
async def solve_all_questions(
    document_id: str,
    payload: QuestionSolveRequest,
    db: AsyncSession = Depends(get_db)
):
    # Fetch questions
    stmt = select(DetectedQuestion).where(
        DetectedQuestion.document_id == document_id
    ).options(selectinload(DetectedQuestion.solutions)).order_by(
        DetectedQuestion.page_number, DetectedQuestion.question_number
    )
    res = await db.execute(stmt)
    questions = res.scalars().all()
    if not questions:
        return []

    style = payload.explanation_style or "exam_oriented"

    for q in questions:
        sol_data = await question_solver.solve_question(
            question_text=q.question_text,
            question_type=q.question_type,
            style=style
        )
        # Check existing
        existing_sol = next((s for s in q.solutions if s.explanation_style == style), None)
        if existing_sol:
            existing_sol.answer_content = sol_data["answer_content"]
            existing_sol.sympy_verification = sol_data.get("sympy_verification")
            existing_sol.status = "completed"
        else:
            new_sol = Solution(
                question_id=q.id,
                explanation_style=style,
                answer_content=sol_data["answer_content"],
                sympy_verification=sol_data.get("sympy_verification"),
                status="completed"
            )
            db.add(new_sol)

    await db.commit()
    db.expire_all()

    reload_res = await db.execute(
        select(DetectedQuestion).where(
            DetectedQuestion.document_id == document_id
        ).options(selectinload(DetectedQuestion.solutions)).order_by(
            DetectedQuestion.page_number, DetectedQuestion.question_number
        )
    )
    return reload_res.scalars().all()

