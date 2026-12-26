import pytest
import pymupdf as fitz
from conftest import signed_in_client
from app.rag.chunker import chunker
from app.rag.embeddings import embeddings_engine

def create_physics_book_pdf() -> bytes:
    doc = fitz.open()
    # Page 1: Classical Mechanics
    p1 = doc.new_page()
    text_p1 = (
        "CHAPTER 1: CLASSICAL MECHANICS\n\n"
        "1.1 Newton's Second Law\n"
        "The fundamental law of mechanics states that the net force acting on a body is proportional "
        "to the rate of change of momentum. For constant mass m, this is formulated as:\n"
        "$$F = m \\cdot a$$\n"
        "where F is the vector force in Newtons, m is the inertial mass in kilograms, "
        "and a is acceleration in meters per second squared.\n"
    )
    p1.insert_text((50, 72), text_p1, fontsize=11)

    # Page 2: Thermodynamics
    p2 = doc.new_page()
    text_p2 = (
        "CHAPTER 2: THERMODYNAMICS\n\n"
        "2.1 The Ideal Gas Law\n"
        "The physical state of an ideal gas is described by the equation of state:\n"
        "$$P \\cdot V = n \\cdot R \\cdot T$$\n"
        "where P is absolute pressure in Pascals, V is volume in cubic meters, n is number of moles, "
        "R is the universal gas constant (8.314 J/(mol K)), and T is thermodynamic temperature in Kelvin.\n"
    )
    p2.insert_text((50, 72), text_p2, fontsize=11)
    
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes

def test_chunker_equation_preservation():
    pages = [
        {"page_number": 1, "text": "Heading 1\n\nSome introductory text.\n\n$$E = m \\cdot c^2$$\n\nConcluding text."},
        {"page_number": 2, "text": "Heading 2\n\nMore thermodynamics text."}
    ]
    chunks = chunker.chunk_document(pages)
    assert len(chunks) >= 2
    # Check that equation was not truncated
    c1 = chunks[0]
    assert "$$E = m \\cdot c^2$$" in c1.content
    assert c1.page_number == 1

@pytest.mark.asyncio
async def test_embeddings_engine_similarity():
    vec_mech1 = await embeddings_engine.get_embedding("Newton second law of motion acceleration force")
    vec_mech2 = await embeddings_engine.get_embedding("Newton acceleration force and mechanical motion")
    vec_thermo = await embeddings_engine.get_embedding("ideal gas pressure temperature volume moles")

    import numpy as np
    sim_same_domain = float(np.dot(vec_mech1, vec_mech2))
    sim_diff_domain = float(np.dot(vec_mech1, vec_thermo))

    assert sim_same_domain > sim_diff_domain

@pytest.mark.asyncio
async def test_rag_chat_endpoints():
    async with signed_in_client() as client:
        # 1. Upload multi-page physics document
        pdf_bytes = create_physics_book_pdf()
        files = {"file": ("physics_textbook.pdf", pdf_bytes, "application/pdf")}
        upload_resp = await client.post("/api/documents/upload", files=files)
        assert upload_resp.status_code == 201
        doc_id = upload_resp.json()["id"]

        # 2. Trigger indexing
        idx_resp = await client.post(f"/api/documents/{doc_id}/index")
        assert idx_resp.status_code == 200
        idx_data = idx_resp.json()
        assert idx_data["chunks_indexed"] >= 2

        # 3. Check index status
        status_resp = await client.get(f"/api/documents/{doc_id}/index-status")
        assert status_resp.status_code == 200
        assert status_resp.json()["is_indexed"] is True
        assert status_resp.json()["chunk_count"] >= 2

        # 4. Chat query about Newton's Second Law -> should cite Page 1
        chat_q1 = await client.post(f"/api/documents/{doc_id}/chat", json={
            "message": "What is Newton's second law and its equation?"
        })
        assert chat_q1.status_code == 200
        data1 = chat_q1.json()
        assert len(data1["citations"]) > 0
        assert data1["citations"][0]["page_number"] == 1
        assert "Newton" in data1["answer"] or "force" in data1["answer"] or "Page 1" in data1["answer"]

        # 5. Chat query about Ideal Gas Law -> should cite Page 2
        chat_q2 = await client.post(f"/api/documents/{doc_id}/chat", json={
            "message": "What is the formula for ideal gas law and universal gas constant?"
        })
        assert chat_q2.status_code == 200
        data2 = chat_q2.json()
        assert len(data2["citations"]) > 0
        assert data2["citations"][0]["page_number"] == 2
        assert "Page 2" in data2["answer"] or "gas" in data2["answer"].lower() or "8.314" in data2["answer"]

        # 6. Query list chunks endpoint
        chunks_resp = await client.get(f"/api/documents/{doc_id}/chunks")
        assert chunks_resp.status_code == 200
        assert len(chunks_resp.json()) >= 2


def test_direct_chat_openings():
    from app.rag.rag_engine import direct_answer, rag_engine
    from app.rag.vector_store import SearchResult

    assert direct_answer("Based on the provided document, a **crest** is a peak [Page 1].") == "A **crest** is a peak [Page 1]."
    assert direct_answer("According to the PDF, the wave rises.") == "The wave rises."
    assert direct_answer("Based on the document layout, choose a font.") == "Based on the document layout, choose a font."
    chunk = SearchResult(chunk_id="wave", page_number=1, content="A crest is a peak.", score=1)
    for query in ("crest", "amplitude"):
        result = rag_engine._synthesize_fallback(query, [chunk])
        assert result.answer == "A crest is a peak. [Page 1]"
        assert result.citations[0].page_number == 1
