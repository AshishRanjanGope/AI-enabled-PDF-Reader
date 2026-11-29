import pytest
import pymupdf as fitz
from httpx import AsyncClient, ASGITransport
from app.main import app

def generate_e2e_exam_textbook() -> bytes:
    doc = fitz.open()
    # Page 1: Chapter 1 Mechanics & Questions
    p1 = doc.new_page()
    text_p1 = (
        "CHAPTER 1: PRINCIPLES OF DYNAMICS\n\n"
        "1.1 Newton's Second Law\n"
        "The force acting on a body is given by:\n"
        "$$F = m \\cdot a$$\n\n"
        "Question 1: Explain the physical significance of Newton's second law.\n\n"
        "Question 2: Calculate the acceleration of a 10 kg mass subject to a 50 N force.\n"
    )
    p1.insert_text((50, 72), text_p1, fontsize=11)

    # Page 2: Chapter 2 Energy & Questions
    p2 = doc.new_page()
    text_p2 = (
        "CHAPTER 2: WORK AND ENERGY\n\n"
        "2.1 Kinetic Energy\n"
        "Kinetic energy is defined as:\n"
        "$$E_k = \\frac{1}{2}m v^2$$\n\n"
        "Question 3: Derive an expression for the work-energy theorem.\n"
    )
    p2.insert_text((50, 72), text_p2, fontsize=11)

    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes

@pytest.mark.asyncio
async def test_full_e2e_study_assistant_lifecycle():
    """
    End-to-End integration test validating all 7 core acceptance workflows from problem.md:
    1. Upload & Digital Extraction
    2. OCR & Equation Normalization
    3. Question Detection & Classification
    4. Step-by-Step AI Question Solver & SymPy Math Verification
    5. Document-Grounded RAG Chat with Page Citations
    6. Multi-Level Summarization & Formula Sheet
    7. Annotations, Bookmarks & Persistence
    """
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # WORKFLOW 1: Upload & Reading
        pdf_bytes = generate_e2e_exam_textbook()
        files = {"file": ("dynamics_course.pdf", pdf_bytes, "application/pdf")}
        upload_resp = await client.post("/api/documents/upload", files=files)
        assert upload_resp.status_code == 201
        doc_data = upload_resp.json()
        doc_id = doc_data["id"]
        assert doc_data["page_count"] == 2

        # WORKFLOW 2: Page Intelligence & OCR
        page1_resp = await client.get(f"/api/documents/{doc_id}/pages/1")
        assert page1_resp.status_code == 200
        page1_data = page1_resp.json()
        assert page1_data["classification"] in ["digital", "scanned"]
        assert len(page1_data["extracted_text"]) > 20

        # Trigger OCR on page 2
        ocr_resp = await client.post(f"/api/documents/{doc_id}/ocr/2", json={"provider": "mock"})
        assert ocr_resp.status_code == 200

        # WORKFLOW 3: Question Detection
        detect_resp = await client.post(f"/api/documents/{doc_id}/detect-questions")
        assert detect_resp.status_code == 200
        questions = detect_resp.json()
        assert len(questions) >= 3

        q_types = {q["question_number"]: q["question_type"] for q in questions}
        assert "1" in q_types
        assert "2" in q_types
        assert q_types["2"] == "numerical"

        # WORKFLOW 4: Step-by-Step AI Solver & SymPy Verification
        q2 = next(q for q in questions if q["question_number"] == "2")
        solve_resp = await client.post(f"/api/questions/{q2['id']}/solve", json={
            "explanation_style": "exam_oriented"
        })
        assert solve_resp.status_code == 200
        q2_solved = solve_resp.json()
        assert len(q2_solved["solutions"]) >= 1
        sol = q2_solved["solutions"][0]
        assert sol["status"] == "completed"
        assert "exam_oriented" in sol["explanation_style"]

        # WORKFLOW 5: Grounded RAG Chat with Page Citations
        # Index document
        idx_resp = await client.post(f"/api/documents/{doc_id}/index")
        assert idx_resp.status_code == 200

        # Chat question
        chat_resp = await client.post(f"/api/documents/{doc_id}/chat", json={
            "message": "What is the formula for kinetic energy and on which page is it?"
        })
        assert chat_resp.status_code == 200
        chat_data = chat_resp.json()
        assert len(chat_data["citations"]) > 0
        assert any(c["page_number"] == 2 for c in chat_data["citations"])

        # WORKFLOW 6: Multi-tier Summaries & Formula Sheet
        formula_sheet_resp = await client.post(f"/api/documents/{doc_id}/summary", json={
            "summary_type": "formula_sheet"
        })
        assert formula_sheet_resp.status_code == 200
        f_sheet = formula_sheet_resp.json()
        assert "Formula" in f_sheet["content"] or "Law" in f_sheet["content"]

        # Contextual Explain
        explain_resp = await client.post("/api/explain", json={
            "selected_text": "F = m * a",
            "style": "simple"
        })
        assert explain_resp.status_code == 200
        assert "Simple Mode" in explain_resp.json()["explanation"] or "Intuition" in explain_resp.json()["explanation"]

        # WORKFLOW 7: Annotations, Bookmarks & Persistence
        # Create Bookmark
        bm_resp = await client.post(f"/api/documents/{doc_id}/bookmarks", json={
            "page_number": 2,
            "title": "Energy Formulas Page"
        })
        assert bm_resp.status_code == 201
        bm_id = bm_resp.json()["id"]

        # Create Highlight Annotation
        ann_resp = await client.post(f"/api/documents/{doc_id}/annotations", json={
            "page_number": 1,
            "annotation_type": "highlight",
            "color": "#fef08a",
            "selected_text": "Newton's Second Law"
        })
        assert ann_resp.status_code == 201
        ann_id = ann_resp.json()["id"]

        # Verify retrieved after reload
        get_bms = await client.get(f"/api/documents/{doc_id}/bookmarks")
        assert any(b["id"] == bm_id for b in get_bms.json())

        get_anns = await client.get(f"/api/documents/{doc_id}/annotations")
        assert any(a["id"] == ann_id for a in get_anns.json())

        # Cleanup
        await client.delete(f"/api/documents/{doc_id}/bookmarks/{bm_id}")
        await client.delete(f"/api/documents/{doc_id}/annotations/{ann_id}")
        del_doc = await client.delete(f"/api/documents/{doc_id}")
        assert del_doc.status_code == 204
