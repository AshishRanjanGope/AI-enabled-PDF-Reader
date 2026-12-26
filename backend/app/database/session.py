from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import declarative_base
from app.core.config import settings
import logging

logger = logging.getLogger(__name__)

# Normalize database URL if needed
db_url = settings.DATABASE_URL
if settings.RENDER_EXTERNAL_URL and not db_url.startswith(("postgresql://", "postgresql+psycopg://")):
    raise RuntimeError("Set DATABASE_URL to the Neon PostgreSQL connection string on Render.")
if db_url.startswith("postgresql://"):
    # Psycopg accepts Neon's standard libpq TLS and channel binding parameters.
    db_url = db_url.replace("postgresql://", "postgresql+psycopg://", 1)
elif db_url.startswith("sqlite:///"):
    db_url = db_url.replace("sqlite:///", "sqlite+aiosqlite:///", 1)

engine = create_async_engine(
    db_url,
    echo=False,
    hide_parameters=True,
    pool_pre_ping=True,
    future=True,
    connect_args={"check_same_thread": False} if "sqlite" in db_url else {}
)

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autocommit=False,
    autoflush=False,
)

Base = declarative_base()

async def get_db():
    async with AsyncSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()

async def init_db():
    async with engine.begin() as conn:
        # Import all models to ensure they register on Base
        from app.models import account, document, question, annotation, chat, summary  # noqa: F401
        await conn.run_sync(Base.metadata.create_all)
    logger.info("Database initialized successfully.")
