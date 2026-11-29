import os
from pathlib import Path
from typing import List
from fastapi import APIRouter, UploadFile, File, Depends, HTTPException, status
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc
from app.database.session import get_db
from app.models.document import Document, DocumentPage, DocumentElement
from app.schemas.document import DocumentResponse, DocumentDetailResponse, DocumentPageResponse
from app.storage.file_storage import storage_service
from app.document_processing.pdf_extractor import pdf_extractor
from app.document_processing.page_renderer import page_renderer
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/documents", tags=["Documents"])

ALLOWED_EXTENSIONS = {".pdf"}
MAX_FILE_SIZE = 100 * 1024 * 1024  # 100 MB limit

@router.post("/upload", response_model=DocumentResponse, status_code=status.HTTP_201_CREATED)
async def upload_document(
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db)
):
    if not file.filename:
        raise HTTPException(status_code=400, detail="Missing filename")
        
    ext = Path(file.filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"Unsupported file format: {ext}. Only PDF files are supported.")

    content = await file.read()
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(status_code=400, detail="File size exceeds maximum permitted limit (100MB).")

    # Save to disk
    doc_id, storage_path, file_size = storage_service.save_upload(content, file.filename)

    # Inspect PDF using PyMuPDF
    try:
        doc_info = pdf_extractor.get_document_info(storage_path)
        page_count = doc_info["page_count"]
        title = doc_info["title"] or Path(file.filename).stem
    except Exception as e:
        logger.error(f"Failed to parse PDF {file.filename}: {e}")
        # Clean up file
        storage_service.delete_document_files(doc_id, storage_path)
        raise HTTPException(status_code=400, detail=f"Invalid or corrupted PDF file: {str(e)}")

    # Create document record
    document = Document(
        id=doc_id,
        user_id="default-user",
        title=title,
        file_name=file.filename,
        file_size=file_size,
        storage_path=storage_path,
        page_count=page_count,
        processing_status="completed",
        document_type="digital"
    )
    db.add(document)
    await db.flush()

    # Extract pages and create DocumentPage records
    try:
        all_pages = pdf_extractor.extract_all_pages(storage_path)
        has_scanned = False
        for p in all_pages:
            page_rec = DocumentPage(
                document_id=doc_id,
                page_number=p["page_number"],
                extracted_text=p["text"],
                classification=p["classification"],
                extraction_method="digital",
                ocr_confidence=1.0 if p["classification"] == "digital" else 0.85,
                processing_status="completed"
            )
            db.add(page_rec)
            await db.flush()

            # Store elements (blocks)
            for b in p.get("blocks", []):
                elem = DocumentElement(
                    page_id=page_rec.id,
                    element_type="paragraph",
                    content=b["text"],
                    bounding_box=b["bbox"]
                )
                db.add(elem)

            if p["classification"] == "scanned":
                has_scanned = True

        if has_scanned:
            document.document_type = "mixed" if any(p["classification"] == "digital" for p in all_pages) else "scanned"

        await db.commit()
        await db.refresh(document)
        return document
    except Exception as e:
        logger.error(f"Error during page extraction for {doc_id}: {e}")
        await db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to process PDF pages: {str(e)}")

@router.get("", response_model=List[DocumentResponse])
async def list_documents(db: AsyncSession = Depends(get_db)):
    stmt = select(Document).order_by(desc(Document.created_at))
    result = await db.execute(stmt)
    return result.scalars().all()

@router.get("/{document_id}", response_model=DocumentDetailResponse)
async def get_document(document_id: str, db: AsyncSession = Depends(get_db)):
    stmt = select(Document).where(Document.id == document_id)
    result = await db.execute(stmt)
    document = result.scalar_one_or_none()
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")

    pages_stmt = select(DocumentPage).where(DocumentPage.document_id == document_id).order_by(DocumentPage.page_number)
    pages_res = await db.execute(pages_stmt)
    pages = pages_res.scalars().all()
    
    # Attach pages to document object for serialization
    doc_dict = {
        "id": document.id,
        "user_id": document.user_id,
        "title": document.title,
        "file_name": document.file_name,
        "file_size": document.file_size,
        "storage_path": document.storage_path,
        "page_count": document.page_count,
        "processing_status": document.processing_status,
        "ocr_status": document.ocr_status,
        "document_type": document.document_type,
        "created_at": document.created_at,
        "updated_at": document.updated_at,
        "pages": pages
    }
    return doc_dict

@router.get("/{document_id}/file")
async def get_document_file(document_id: str, db: AsyncSession = Depends(get_db)):
    stmt = select(Document).where(Document.id == document_id)
    result = await db.execute(stmt)
    document = result.scalar_one_or_none()
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")

    file_path = storage_service.get_file_path(document.storage_path)
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Physical PDF file not found on disk")

    return FileResponse(
        path=str(file_path),
        media_type="application/pdf",
        filename=document.file_name,
        content_disposition_type="inline"
    )

@router.get("/{document_id}/pages/{page_number}/image")
async def get_page_image(document_id: str, page_number: int, db: AsyncSession = Depends(get_db)):
    stmt = select(Document).where(Document.id == document_id)
    result = await db.execute(stmt)
    document = result.scalar_one_or_none()
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")

    file_path = storage_service.get_file_path(document.storage_path)
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="PDF file not found")

    try:
        image_path = page_renderer.render_page_image(str(file_path), page_number)
        return FileResponse(path=image_path, media_type="image/png")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to render page image: {str(e)}")

@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_document(document_id: str, db: AsyncSession = Depends(get_db)):
    stmt = select(Document).where(Document.id == document_id)
    result = await db.execute(stmt)
    document = result.scalar_one_or_none()
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")

    # Clean up files on disk
    storage_service.delete_document_files(document.id, document.storage_path)

    # Delete record (cascading deletes related pages, chunks, questions, annotations)
    await db.delete(document)
    await db.commit()
    return None
