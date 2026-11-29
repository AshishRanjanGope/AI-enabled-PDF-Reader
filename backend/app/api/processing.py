from typing import Optional, List, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, status, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.database.session import get_db
from app.models.document import Document, DocumentPage, DocumentElement
from app.schemas.processing import (
    OCRRequest, OCRResponse, PageCorrectionRequest,
    ProcessingStatusResponse, PageDetailResponse
)
from app.storage.file_storage import storage_service
from app.document_processing.pdf_classifier import pdf_classifier
from app.document_processing.page_renderer import page_renderer
from app.document_processing.ocr_engine import ocr_engine
from app.document_processing.equation_extractor import equation_extractor
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/documents", tags=["Processing & OCR"])

@router.get("/{document_id}/processing-status", response_model=ProcessingStatusResponse)
async def get_processing_status(document_id: str, db: AsyncSession = Depends(get_db)):
    stmt = select(Document).where(Document.id == document_id)
    res = await db.execute(stmt)
    doc = res.scalar_one_or_none()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    pages_stmt = select(DocumentPage).where(DocumentPage.document_id == document_id).order_by(DocumentPage.page_number)
    pages_res = await db.execute(pages_stmt)
    pages = pages_res.scalars().all()

    pages_requiring_ocr = [p.page_number for p in pages if p.classification in ("scanned", "mixed")]

    classified = [
        {
            "page_number": p.page_number,
            "classification": p.classification,
            "ocr_confidence": p.ocr_confidence,
            "extraction_method": p.extraction_method,
            "has_text": bool(p.extracted_text and len(p.extracted_text.strip()) > 10)
        }
        for p in pages
    ]

    return ProcessingStatusResponse(
        document_id=doc.id,
        processing_status=doc.processing_status,
        ocr_status=doc.ocr_status,
        document_type=doc.document_type,
        page_count=doc.page_count,
        pages_requiring_ocr=pages_requiring_ocr,
        classified_pages=classified
    )

@router.get("/{document_id}/pages/{page_number}", response_model=PageDetailResponse)
async def get_page_detail(document_id: str, page_number: int, db: AsyncSession = Depends(get_db)):
    stmt = select(DocumentPage).where(
        DocumentPage.document_id == document_id,
        DocumentPage.page_number == page_number
    )
    res = await db.execute(stmt)
    page = res.scalar_one_or_none()
    if not page:
        raise HTTPException(status_code=404, detail="Page not found")

    # Fetch elements for equations
    elem_stmt = select(DocumentElement).where(DocumentElement.page_id == page.id)
    elem_res = await db.execute(elem_stmt)
    elements = elem_res.scalars().all()
    
    blocks = [{"text": e.content, "bbox": e.bounding_box} for e in elements]
    equations = [eq.to_dict() for eq in equation_extractor.extract_equations_from_blocks(blocks)]

    return PageDetailResponse(
        id=page.id,
        document_id=page.document_id,
        page_number=page.page_number,
        extracted_text=page.extracted_text,
        original_page_image_path=page.original_page_image_path,
        extraction_method=page.extraction_method,
        ocr_confidence=page.ocr_confidence,
        classification=page.classification,
        processing_status=page.processing_status,
        equations=equations
    )

@router.post("/{document_id}/ocr/{page_number}", response_model=OCRResponse)
async def run_page_ocr(
    document_id: str,
    page_number: int,
    payload: OCRRequest = OCRRequest(),
    db: AsyncSession = Depends(get_db)
):
    stmt = select(Document).where(Document.id == document_id)
    doc_res = await db.execute(stmt)
    document = doc_res.scalar_one_or_none()
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")

    page_stmt = select(DocumentPage).where(
        DocumentPage.document_id == document_id,
        DocumentPage.page_number == page_number
    )
    page_res = await db.execute(page_stmt)
    page = page_res.scalar_one_or_none()
    if not page:
        raise HTTPException(status_code=404, detail="Page not found")

    file_path = storage_service.get_file_path(document.storage_path)
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Physical PDF file missing")

    try:
        # 1. Render high-resolution page image
        image_path = page_renderer.render_page_image(str(file_path), page_number, dpi=180)
        
        # 2. Run OCR via configured OCR provider
        ocr_result = await ocr_engine.run_ocr_on_image(image_path, payload.provider)

        # 3. Update DocumentPage record
        page.extracted_text = ocr_result.text
        page.extraction_method = f"ocr_{ocr_result.provider}"
        page.ocr_confidence = ocr_result.confidence
        page.original_page_image_path = image_path
        page.processing_status = "completed"

        document.ocr_status = "completed"

        await db.commit()
        await db.refresh(page)

        return OCRResponse(
            document_id=document_id,
            page_number=page_number,
            provider=ocr_result.provider,
            extracted_text=ocr_result.text,
            latex_equations=ocr_result.latex_equations,
            confidence=ocr_result.confidence,
            is_uncertain=ocr_result.is_uncertain,
            warning_message=ocr_result.warning_message
        )
    except Exception as e:
        logger.error(f"OCR failed on document {document_id} page {page_number}: {e}")
        raise HTTPException(status_code=500, detail=f"OCR execution failed: {str(e)}")

@router.patch("/{document_id}/pages/{page_number}/correct", response_model=PageDetailResponse)
async def correct_page_text(
    document_id: str,
    page_number: int,
    payload: PageCorrectionRequest,
    db: AsyncSession = Depends(get_db)
):
    page_stmt = select(DocumentPage).where(
        DocumentPage.document_id == document_id,
        DocumentPage.page_number == page_number
    )
    page_res = await db.execute(page_stmt)
    page = page_res.scalar_one_or_none()
    if not page:
        raise HTTPException(status_code=404, detail="Page not found")

    page.extracted_text = payload.corrected_text
    page.extraction_method = "manual_correction"
    page.ocr_confidence = 1.0  # User verified
    await db.commit()
    await db.refresh(page)

    return PageDetailResponse(
        id=page.id,
        document_id=page.document_id,
        page_number=page.page_number,
        extracted_text=page.extracted_text,
        original_page_image_path=page.original_page_image_path,
        extraction_method=page.extraction_method,
        ocr_confidence=page.ocr_confidence,
        classification=page.classification,
        processing_status=page.processing_status,
        equations=[]
    )

@router.post("/{document_id}/ocr-all")
async def ocr_entire_document(
    document_id: str,
    payload: Optional[OCRRequest] = None,
    db: AsyncSession = Depends(get_db)
):
    doc_stmt = select(Document).where(Document.id == document_id)
    doc_res = await db.execute(doc_stmt)
    document = doc_res.scalar_one_or_none()
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")

    file_path = storage_service.get_file_path(document.storage_path)
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="PDF file not found")

    pages_stmt = select(DocumentPage).where(DocumentPage.document_id == document_id).order_by(DocumentPage.page_number)
    pages_res = await db.execute(pages_stmt)
    pages = pages_res.scalars().all()

    provider_name = payload.provider if payload else None
    results = []

    for page in pages:
        image_path = page_renderer.render_page_image(str(file_path), page.page_number, dpi=180)
        ocr_result = await ocr_engine.run_ocr_on_image(image_path, provider_name)

        page.extracted_text = ocr_result.text
        page.extraction_method = f"ocr_{ocr_result.provider}"
        page.ocr_confidence = ocr_result.confidence
        page.original_page_image_path = image_path
        page.processing_status = "completed"

        results.append({
            "page_number": page.page_number,
            "provider": ocr_result.provider,
            "text": ocr_result.text,
            "confidence": ocr_result.confidence
        })

    document.ocr_status = "completed"
    await db.commit()

    # Automatically chunk & re-index vector store so AI can answer questions immediately
    from app.rag.chunker import chunker
    from app.rag.vector_store import vector_store
    from app.models.document import DocumentChunk
    from sqlalchemy import delete

    pages_data = [{"page_number": p.page_number, "text": p.extracted_text or ""} for p in pages]
    chunks = chunker.chunk_document(pages_data)
    if chunks:
        await db.execute(delete(DocumentChunk).where(DocumentChunk.document_id == document_id))
        await vector_store.index_chunks(db, document_id, chunks)

    return {
        "document_id": document_id,
        "pages_processed": len(results),
        "results": results
    }
