from pathlib import Path
from typing import List
from fastapi import APIRouter, UploadFile, File, Depends, HTTPException, status
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc
from app.database.session import get_db
from app.api.auth import current_account
from app.models.account import Account
from app.models.document import Document, DocumentPage
from app.schemas.document import DocumentResponse, DocumentDetailResponse, DocumentPageResponse
from app.storage.file_storage import storage_service
from app.document_processing.import_pdf import import_pdf
from app.document_processing.page_renderer import page_renderer

router = APIRouter(prefix="/api/documents", tags=["Documents"])

ALLOWED_EXTENSIONS = {".pdf"}
MAX_FILE_SIZE = 100 * 1024 * 1024  # 100 MB limit

@router.post("/upload", response_model=DocumentResponse, status_code=status.HTTP_201_CREATED)
async def upload_document(
    file: UploadFile = File(...),
    account: Account = Depends(current_account),
    db: AsyncSession = Depends(get_db)
):
    if not file.filename:
        raise HTTPException(status_code=400, detail="Missing filename")
        
    ext = Path(file.filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"Unsupported file format: {ext}. Only PDF files are supported.")

    content = await file.read(MAX_FILE_SIZE + 1)
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(status_code=400, detail="File size exceeds maximum permitted limit (100MB).")

    document = await import_pdf(db, account.id, file.filename, content)
    try:
        await db.commit()
    except Exception:
        storage_service.delete_document_files(document.id, document.storage_path)
        raise
    return document


@router.get("", response_model=List[DocumentResponse])
async def list_documents(account: Account = Depends(current_account), db: AsyncSession = Depends(get_db)):
    stmt = select(Document).where(Document.user_id == account.id).order_by(desc(Document.created_at))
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
