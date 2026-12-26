import pymupdf
from httpx import ASGITransport, AsyncClient
from conftest import signed_in_client
from app.main import app


async def test_authentication_and_revocation():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="https://test") as client:
        credentials = {"email": "Reader@example.com", "password": "secure-test-password"}
        assert (await client.get("/api/documents")).status_code == 401
        assert (await client.post("/api/auth/register", json=credentials, headers={"origin": "https://elsewhere.test"})).status_code == 403
        result = await client.post("/api/auth/register", json=credentials)
        assert result.status_code == 201
        assert result.json()["email"] == "reader@example.com"
        assert "httponly" in result.headers["set-cookie"].lower()
        assert "secure" in result.headers["set-cookie"].lower()
        assert (await client.post("/api/auth/register", json=credentials)).status_code == 409
        assert (await client.get("/api/auth/me")).json()["remainingSeconds"] > 0
        assert (await client.get("/api/documents", headers={"X-Reader-Account": "other"})).status_code == 401
        old = client.cookies.get("smartpdf_session")
        assert (await client.post("/api/auth/logout")).status_code == 204
        assert (await client.get("/api/auth/me", headers={"cookie": f"smartpdf_session={old}"})).status_code == 401
        assert (await client.post("/api/auth/login", json={**credentials, "password": "wrong-password"})).status_code == 401
        assert (await client.post("/api/auth/login", json=credentials)).json() == result.json()


async def test_private_workspace():
    async with signed_in_client() as owner, signed_in_client() as other:
        with pymupdf.open() as pdf:
            pdf.new_page()
            upload = await owner.post("/api/documents/upload", files={"file": ("private.pdf", pdf.tobytes(), "application/pdf")})
        assert upload.status_code == 201, upload.text
        url = "/api/documents/" + upload.json()["id"]
        assert (await owner.get(url + "/file")).status_code == 200
        assert (await other.get("/api/documents")).json() == []
        for path in ["", "/file", "/pages/1", "/pages/1/image", "/annotations", "/bookmarks",
                     "/summaries", "/chunks", "/questions", "/processing-status"]:
            assert (await other.get(url + path)).status_code == 404
        assert (await other.post(url + "/chat", json={"message": "hello"})).status_code == 404
        assert (await other.delete(url)).status_code == 404
        for resource, payload in [("annotations", {"annotation_type": "note"}), ("bookmarks", {"title": "A"})]:
            data = {"page_number": 1, **payload}
            assert (await other.post(url + "/" + resource, json=data)).status_code == 404
            item = await owner.post(url + "/" + resource, json=data)
            assert item.status_code == 201, item.text
            target = "/api/" + resource + "/" + item.json()["id"]
            assert (await other.delete(target)).status_code == 404
            assert (await owner.delete(target)).status_code == 204
        library = {"folders": [{"id": "a", "parent": "", "name": "private"}],
                   "names": {}, "locations": {}, "current": "", "view": "large"}
        assert (await owner.put("/api/auth/library", json=library)).status_code == 204
        assert (await owner.get("/api/auth/me")).json()["library"] == library
        assert (await other.get("/api/auth/me")).json()["library"] == {}
