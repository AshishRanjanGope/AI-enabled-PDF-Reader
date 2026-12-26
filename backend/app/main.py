import asyncio
from contextlib import asynccontextmanager, suppress
from app.demo import cleanup_loop
from fastapi import Depends, FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.database.session import engine, init_db
from app.api import auth, health, documents, annotations, processing, questions, chat, summaries
import logging

logging.basicConfig(
    level=logging.INFO if settings.DEBUG else logging.WARNING,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger("smartpdf")

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Initializing database and storage directories...")
    # Ensure storage paths exist
    _ = settings.storage_path
    # Initialize DB tables
    await init_db()
    app.state.sessions_changed = asyncio.Event()
    cleaner = asyncio.create_task(cleanup_loop(app.state.sessions_changed))
    try:
        yield
    finally:
        cleaner.cancel()
        with suppress(asyncio.CancelledError):
            await cleaner
        await engine.dispose()
        logger.info("Application shutting down...")

app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    lifespan=lifespan
)

origins = list(settings.CORS_ORIGINS)
if settings.RENDER_EXTERNAL_URL:
    origins = [settings.RENDER_EXTERNAL_URL.rstrip("/")] + [
        origin for origin in origins if origin.startswith("https://")
    ]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(health.router)
app.include_router(auth.router)
for module in (documents, annotations, processing, questions, chat, summaries):
    app.include_router(module.router, dependencies=[Depends(auth.require_owner)])


@app.middleware("http")
async def protect_private_data(request: Request, call_next):
    if request.method not in {"GET", "HEAD", "OPTIONS"}:
        origin = request.headers.get("origin")
        if request.headers.get("sec-fetch-site") == "cross-site" or (
            origin and origin != str(request.base_url).rstrip("/") and origin not in origins
        ):
            return JSONResponse({"detail": "Untrusted origin"}, status_code=403)
    response = await call_next(request)
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "private, no-store"
    return response

if settings.WEB_DIST_DIR:
    # Keep this last so API routes take precedence. Never mount private uploads.
    app.mount("/", StaticFiles(directory=settings.WEB_DIST_DIR, html=True), name="website")
else:
    @app.get("/")
    async def root():
        return {
            "name": settings.PROJECT_NAME,
            "version": settings.VERSION,
            "docs_url": "/docs",
            "status": "running"
        }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host=settings.HOST, port=settings.PORT, reload=True)
