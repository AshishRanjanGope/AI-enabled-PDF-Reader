import pytest
import pymupdf as fitz
from httpx import AsyncClient, ASGITransport
from app.main import app
from app.document_processing.equation_extractor import equation_extractor
from app.document_processing.pdf_classifier import PDFClassifier
from app.document_processing.ocr_engine import ocr_engine

def create_sample_stem_pdf() -> bytes:
    doc = fitz.open()
    p1 = doc.new_page()
    p1.insert_text((50, 72), "ELECTROMAGNETIC FIELD THEORY", fontsize=14)
    p1.insert_text((50, 100), "E1 = 4.44 * f * N1 * Phi_max", fontsize=12)
    p1.insert_text((50, 130), "K = N2 / N1 = V2 / V1", fontsize=12)
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes

def test_equation_extractor_normalization():
    raw = "E1 = 4.44 * f * N1 * Phi_max"
    latex = equation_extractor.normalize_to_latex(raw)
    assert "E_1" in latex
    assert "\\cdot" in latex
    assert "\\Phi_{max}" in latex

    fraction_raw = "K = N2 / N1"
    fraction_latex = equation_extractor.normalize_to_latex(fraction_raw)
    assert "\\frac{N_2}{N_1}" in fraction_latex

@pytest.mark.asyncio
async def test_ocr_provider_abstraction(tmp_path):
    # Create dummy image
    img_path = tmp_path / "test_page.png"
    pix = fitz.Pixmap(fitz.csRGB, (0, 0, 100, 100), False)
    pix.save(str(img_path))

    res = await ocr_engine.run_ocr_on_image(str(img_path), provider_name="mock")
    assert res.provider == "mock_local"
    assert res.confidence > 0.8
    assert len(res.latex_equations) > 0
    assert not res.is_uncertain

@pytest.mark.asyncio
async def test_processing_and_ocr_endpoints():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Upload STEM PDF
        pdf_bytes = create_sample_stem_pdf()
        files = {"file": ("stem_test.pdf", pdf_bytes, "application/pdf")}
        upload_resp = await client.post("/api/documents/upload", files=files)
        assert upload_resp.status_code == 201
        doc_id = upload_resp.json()["id"]

        # 2. Check processing status
        status_resp = await client.get(f"/api/documents/{doc_id}/processing-status")
        assert status_resp.status_code == 200
        status_data = status_resp.json()
        assert status_data["document_id"] == doc_id
        assert len(status_data["classified_pages"]) == 1

        # 3. Check page detail & equations
        page_resp = await client.get(f"/api/documents/{doc_id}/pages/1")
        assert page_resp.status_code == 200
        page_data = page_resp.json()
        assert page_data["page_number"] == 1
        assert len(page_data["equations"]) >= 1

        # 4. Trigger Page OCR
        ocr_resp = await client.post(f"/api/documents/{doc_id}/ocr/1", json={"provider": "mock"})
        assert ocr_resp.status_code == 200
        ocr_data = ocr_resp.json()
        assert ocr_data["provider"] == "mock_local"
        assert len(ocr_data["latex_equations"]) > 0

        # 5. Manual correction
        corrected_text = "Verified: E_1 = 4.44 \\cdot f \\cdot N_1 \\cdot \\Phi_{max}"
        correct_resp = await client.patch(
            f"/api/documents/{doc_id}/pages/1/correct",
            json={"corrected_text": corrected_text}
        )
        assert correct_resp.status_code == 200
        assert correct_resp.json()["extracted_text"] == corrected_text
        assert correct_resp.json()["ocr_confidence"] == 1.0

        # Cleanup
        await client.delete(f"/api/documents/{doc_id}")
