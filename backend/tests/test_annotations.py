import pytest
import pymupdf as fitz
from httpx import AsyncClient, ASGITransport
from app.main import app

def create_sample_pdf() -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((50, 72), "Sample annotation test PDF content.", fontsize=12)
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes

@pytest.mark.asyncio
async def test_annotations_and_bookmarks_endpoints():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Upload a document
        pdf_bytes = create_sample_pdf()
        files = {"file": ("annot_test.pdf", pdf_bytes, "application/pdf")}
        upload_resp = await client.post("/api/documents/upload", files=files)
        assert upload_resp.status_code == 201
        doc_id = upload_resp.json()["id"]

        # 2. Create Annotation (Highlight)
        annot_payload = {
            "page_number": 1,
            "annotation_type": "highlight",
            "color": "#ffeb3b",
            "selected_text": "Sample annotation test",
            "bounding_box": [50.0, 72.0, 200.0, 84.0],
            "annotation_content": "Important introductory sentence"
        }
        create_annot_resp = await client.post(
            f"/api/documents/{doc_id}/annotations",
            json=annot_payload
        )
        assert create_annot_resp.status_code == 201
        annot_data = create_annot_resp.json()
        annot_id = annot_data["id"]
        assert annot_data["document_id"] == doc_id
        assert annot_data["selected_text"] == "Sample annotation test"

        # 3. List Annotations
        list_annot_resp = await client.get(f"/api/documents/{doc_id}/annotations")
        assert list_annot_resp.status_code == 200
        annots = list_annot_resp.json()
        assert len(annots) == 1
        assert annots[0]["id"] == annot_id

        # 4. Update Annotation
        update_resp = await client.patch(
            f"/api/annotations/{annot_id}",
            json={"color": "#4caf50", "annotation_content": "Updated note comment"}
        )
        assert update_resp.status_code == 200
        assert update_resp.json()["color"] == "#4caf50"
        assert update_resp.json()["annotation_content"] == "Updated note comment"

        # 5. Delete Annotation
        del_annot_resp = await client.delete(f"/api/annotations/{annot_id}")
        assert del_annot_resp.status_code == 204

        # Verify Annotation Deleted
        list_after_del = await client.get(f"/api/documents/{doc_id}/annotations")
        assert len(list_after_del.json()) == 0

        # 6. Create Bookmark
        bm_payload = {"page_number": 1, "title": "Chapter 1 Intro Bookmark"}
        create_bm_resp = await client.post(
            f"/api/documents/{doc_id}/bookmarks",
            json=bm_payload
        )
        assert create_bm_resp.status_code == 201
        bm_data = create_bm_resp.json()
        bm_id = bm_data["id"]
        assert bm_data["title"] == "Chapter 1 Intro Bookmark"

        # 7. List Bookmarks
        list_bm_resp = await client.get(f"/api/documents/{doc_id}/bookmarks")
        assert list_bm_resp.status_code == 200
        assert len(list_bm_resp.json()) == 1

        # 8. Delete Bookmark
        del_bm_resp = await client.delete(f"/api/bookmarks/{bm_id}")
        assert del_bm_resp.status_code == 204

        # Cleanup Document
        await client.delete(f"/api/documents/{doc_id}")
