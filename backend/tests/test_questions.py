import pytest
import pymupdf as fitz
from httpx import AsyncClient, ASGITransport
from app.main import app

def create_exam_pdf() -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    text = (
        "Mid-Term Examination: Engineering Physics\n\n"
        "Question 1: Explain the principle of conservation of energy with two practical examples.\n\n"
        "Question 2: Derive an expression for the time period of a simple pendulum.\n\n"
        "Question 3: Calculate the current flowing through a 10 ohm resistor when connected to a 50 V power supply.\n\n"
        "Question 4: Which of the following is the unit of electric charge?\n"
        "(A) Ampere (B) Coulomb (C) Volt (D) Watt\n"
    )
    page.insert_text((50, 72), text, fontsize=11)
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes

@pytest.mark.asyncio
async def test_question_detection_and_management():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Upload sample exam PDF
        pdf_bytes = create_exam_pdf()
        files = {"file": ("physics_exam.pdf", pdf_bytes, "application/pdf")}
        upload_resp = await client.post("/api/documents/upload", files=files)
        assert upload_resp.status_code == 201
        doc_id = upload_resp.json()["id"]

        # 2. Trigger question detection
        detect_resp = await client.post(f"/api/documents/{doc_id}/detect-questions")
        assert detect_resp.status_code == 200
        detected = detect_resp.json()
        assert len(detected) >= 3

        # Verify question types detected heuristically
        q_types = {q["question_number"]: q["question_type"] for q in detected}
        assert "1" in q_types
        assert q_types["1"] == "theory"
        assert "2" in q_types
        assert q_types["2"] == "derivation"
        assert "3" in q_types
        assert q_types["3"] == "numerical"

        # 3. Retrieve questions via GET
        get_resp = await client.get(f"/api/documents/{doc_id}/questions")
        assert get_resp.status_code == 200
        questions = get_resp.json()
        assert len(questions) == len(detected)

        # 4. Patch a question (edit text or type)
        q1_id = questions[0]["id"]
        patch_resp = await client.patch(f"/api/questions/{q1_id}", json={
            "question_type": "theory",
            "question_text": "Updated Question 1 text: Explain conservation of energy."
        })
        assert patch_resp.status_code == 200
        assert patch_resp.json()["question_text"] == "Updated Question 1 text: Explain conservation of energy."

        # 5. Solve question with exam_oriented style
        q3 = next(q for q in questions if q["question_number"] == "3")
        solve_resp = await client.post(f"/api/questions/{q3['id']}/solve", json={
            "explanation_style": "exam_oriented"
        })
        assert solve_resp.status_code == 200
        solved_q = solve_resp.json()
        assert len(solved_q["solutions"]) >= 1
        sol = solved_q["solutions"][0]
        assert sol["explanation_style"] == "exam_oriented"
        assert sol["status"] == "completed"
        assert "5.00" in sol["answer_content"] or "5" in sol["answer_content"]
        assert sol["sympy_verification"] is not None
        assert sol["sympy_verification"]["verified"] is True

        # 6. Solve all questions in document
        solve_all_resp = await client.post(f"/api/documents/{doc_id}/solve-all", json={
            "explanation_style": "detailed"
        })
        assert solve_all_resp.status_code == 200
        all_solved = solve_all_resp.json()
        assert len(all_solved) >= 3
        for item in all_solved:
            assert len(item["solutions"]) >= 1

        # 7. Delete a question
        del_resp = await client.delete(f"/api/questions/{q1_id}")
        assert del_resp.status_code == 204

        # Confirm deletion in list
        get_again = await client.get(f"/api/documents/{doc_id}/questions")
        remaining_ids = [q["id"] for q in get_again.json()]
        assert q1_id not in remaining_ids
