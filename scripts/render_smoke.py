"""Run only against the disposable CI database and file store."""
from fastapi.testclient import TestClient

from app.main import app

origin = "https://smartpdf-ci.onrender.com"
with TestClient(app, base_url=origin, headers={"Origin": origin}) as client:
    assert 'id="root"' in client.get("/").text
    assert client.get("/reading.svg").status_code == 200
    assert client.get("/api/health").json()["status"] == "healthy"
    assert client.get("/api/documents").status_code == 401
    created = client.post("/api/auth/demo")
    assert created.status_code == 201, created.text
    assert "secure" in created.headers["set-cookie"].lower()
    documents = client.get("/api/documents").json()
    assert len(documents) == 3
    pdf = f"/api/documents/{documents[0]['id']}/file"
    assert client.get(pdf).content.startswith(b"%PDF")
    assert client.post("/api/auth/logout").status_code == 204
    assert client.get(pdf).status_code == 401
    print("Website, HTTPS cookies, demo, private PDFs and logout passed.")
