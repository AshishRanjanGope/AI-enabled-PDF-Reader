import pytest
import pymupdf as fitz
from httpx import AsyncClient, ASGITransport
from app.main import app

def create_engineering_pdf() -> bytes:
    doc = fitz.open()
    # Page 1
    p1 = doc.new_page()
    text1 = (
        "ELECTRICAL ENGINEERING: CIRCUIT THEORY\n\n"
        "Ohm's Law states that current through a conductor is directly proportional to voltage.\n"
        "Formula: $$V = I \\cdot R$$\n"
        "where V is voltage (Volts), I is current (Amperes), and R is resistance (Ohms).\n"
    )
    p1.insert_text((50, 72), text1, fontsize=11)

    # Page 2
    p2 = doc.new_page()
    text2 = (
        "ELECTRICAL POWER & ENERGY\n\n"
        "Electrical power dissipated in a resistive circuit is given by Joule's Law:\n"
        "Formula: $$P = I^2 \\cdot R = \\frac{V^2}{R}$$\n"
        "where P is power in Watts (W).\n"
    )
    p2.insert_text((50, 72), text2, fontsize=11)

    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes

@pytest.mark.asyncio
async def test_summary_endpoints():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Upload sample PDF
        pdf_bytes = create_engineering_pdf()
        files = {"file": ("circuits_handbook.pdf", pdf_bytes, "application/pdf")}
        upload_resp = await client.post("/api/documents/upload", files=files)
        assert upload_resp.status_code == 201
        doc_id = upload_resp.json()["id"]

        # 2. Generate full document summary
        sum_resp1 = await client.post(f"/api/documents/{doc_id}/summary", json={
            "summary_type": "full_document"
        })
        assert sum_resp1.status_code == 200
        data1 = sum_resp1.json()
        assert data1["summary_type"] == "full_document"
        assert len(data1["content"]) > 50
        assert data1["key_points"] is not None

        # 3. Generate page-level summary
        sum_resp2 = await client.post(f"/api/documents/{doc_id}/summary", json={
            "summary_type": "page",
            "page_number": 1
        })
        assert sum_resp2.status_code == 200
        data2 = sum_resp2.json()
        assert data2["summary_type"] == "page"
        assert data2["page_number"] == 1

        # 4. Generate formula sheet
        sum_resp3 = await client.post(f"/api/documents/{doc_id}/summary", json={
            "summary_type": "formula_sheet"
        })
        assert sum_resp3.status_code == 200
        data3 = sum_resp3.json()
        assert data3["summary_type"] == "formula_sheet"
        assert "Formula" in data3["content"] or "Law" in data3["content"] or "V = I" in data3["content"]

        # 5. List document summaries
        list_resp = await client.get(f"/api/documents/{doc_id}/summaries")
        assert list_resp.status_code == 200
        all_sums = list_resp.json()
        assert len(all_sums) >= 3

@pytest.mark.asyncio
async def test_explain_endpoint():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Test Simple style
        resp_simple = await client.post("/api/explain", json={
            "selected_text": "V = I * R",
            "style": "simple"
        })
        assert resp_simple.status_code == 200
        assert "Simple Mode" in resp_simple.json()["explanation"] or "Intuition" in resp_simple.json()["explanation"]

        # Test Formula style
        resp_formula = await client.post("/api/explain", json={
            "selected_text": "E = m * c^2",
            "style": "formula"
        })
        assert resp_formula.status_code == 200
        assert "Formula Mode" in resp_formula.json()["explanation"] or "Symbolic Breakdown" in resp_formula.json()["explanation"]
