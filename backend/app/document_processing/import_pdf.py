import logging
from pathlib import Path

from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.document_processing.pdf_extractor import pdf_extractor
from app.models.document import Document, DocumentPage, DocumentElement
from app.storage.file_storage import storage_service

logger = logging.getLogger(__name__)


async def import_pdf(db: AsyncSession, owner_id: str, filename: str, content: bytes) -> Document:
    """Stage a PDF and its extracted text in the caller's transaction."""
    # Save to disk
    doc_id, storage_path, file_size = storage_service.save_upload(content, filename)

    # Inspect PDF using PyMuPDF
    try:
        doc_info = pdf_extractor.get_document_info(storage_path)
        page_count = doc_info["page_count"]
        title = doc_info["title"]
        if not title or title == Path(storage_path).name:
            title = Path(filename).stem
    except Exception as e:
        logger.error(f"Failed to parse PDF {filename}: {e}")
        # Clean up file
        storage_service.delete_document_files(doc_id, storage_path)
        raise HTTPException(status_code=400, detail=f"Invalid or corrupted PDF file: {str(e)}")

    # Create document record
    document = Document(
        id=doc_id,
        user_id=owner_id,
        title=title,
        file_name=filename,
        file_size=file_size,
        storage_path=storage_path,
        page_count=page_count,
        processing_status="completed",
        document_type="digital"
    )

    # Extract pages and create DocumentPage records
    try:
        db.add(document)
        await db.flush()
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

        await db.flush()
        return document
    except Exception as e:
        logger.error(f"Error during page extraction for {doc_id}: {e}")
        storage_service.delete_document_files(doc_id, storage_path)
        await db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to process PDF pages: {str(e)}")
