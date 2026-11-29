import pytest
import io
import pymupdf as fitz
from httpx import AsyncClient, ASGITransport
from app.main import app

def create_sample_pdf(text: str = "Test document content for SmartPdfReader.") -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((50, 72), text, fontsize=12)
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes

@pytest.mark.asyncio
async def test_document_upload_and_lifecycle():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        pdf_bytes = create_sample_pdf("Hello SmartPdfReader! This is a digital PDF test.")
        
        # Upload
        files = {"file": ("test_doc.pdf", pdf_bytes, "application/pdf")}
        upload_resp = await client.post("/api/documents/upload", files=files)
        assert upload_resp.status_code == 201
        doc_data = upload_resp.json()
        doc_id = doc_data["id"]
        assert doc_data["file_name"] == "test_doc.pdf"
        assert doc_data["page_count"] == 1
        assert doc_data["document_type"] == "digital"
        
        # Get details
        detail_resp = await client.get(f"/api/documents/{doc_id}")
        assert detail_resp.status_code == 200
        detail_data = detail_resp.json()
        assert len(detail_data["pages"]) == 1
        assert "Hello SmartPdfReader" in detail_data["pages"][0]["extracted_text"]
        
        # Stream file
        file_resp = await client.get(f"/api/documents/{doc_id}/file")
        assert file_resp.status_code == 200
        assert file_resp.headers["content-type"] == "application/pdf"
        
        # Delete document
        delete_resp = await client.delete(f"/api/documents/{doc_id}")
        assert delete_resp.status_code == 204
        
        # Confirm deleted
        get_again = await client.get(f"/api/documents/{doc_id}")
        assert get_again.status_code == 404

@pytest.mark.asyncio
async def test_sample_multi_page_upload():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Create a 2-page PDF
        doc = fitz.open()
        p1 = doc.new_page()
        p1.insert_text((50, 72), "Chapter 1: Principles of Transformers. E = 4.44 * f * N * Phi", fontsize=12)
        p2 = doc.new_page()
        p2.insert_text((50, 72), "1. Derive the EMF equation of a single phase transformer.", fontsize=12)
        pdf_bytes = doc.tobytes()
        doc.close()

        files = {"file": ("sample_transformer.pdf", pdf_bytes, "application/pdf")}
        upload_resp = await client.post("/api/documents/upload", files=files)
        assert upload_resp.status_code == 201
        doc_data = upload_resp.json()
        doc_id = doc_data["id"]
        assert doc_data["page_count"] == 2
        
        # Verify page preview image generation
        img_resp = await client.get(f"/api/documents/{doc_id}/pages/1/image")
        assert img_resp.status_code == 200
        assert img_resp.headers["content-type"] == "image/png"
