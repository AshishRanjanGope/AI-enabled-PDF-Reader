from typing import List, Optional
from pydantic_settings import BaseSettings, SettingsConfigDict
from pathlib import Path
import os

class Settings(BaseSettings):
    PROJECT_NAME: str = "SmartPdfReader API"
    VERSION: str = "1.0.0"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True
    HOST: str = "127.0.0.1"
    PORT: int = 8000
    
    # CORS
    CORS_ORIGINS: List[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]
    
    # Database (Default to SQLite with aiosqlite for zero-config local run)
    DATABASE_URL: str = "sqlite+aiosqlite:///./smartpdf.db"
    
    # Local Storage
    LOCAL_STORAGE_DIR: str = "./storage"
    
    # AI Credentials (Optional in mock/dev mode)
    OPENAI_API_KEY: Optional[str] = None
    OPENAI_BASE_URL: Optional[str] = None
    OPENAI_CHAT_MODEL: str = "gpt-4o-mini"
    OPENAI_VISION_MODEL: str = "gpt-4o"
    OPENAI_EMBEDDING_MODEL: str = "text-embedding-3-small"
    
    # Mathpix Credentials (Optional in mock/dev mode)
    MATHPIX_APP_ID: Optional[str] = None
    MATHPIX_APP_KEY: Optional[str] = None
    
    # Provider Flags
    OCR_PROVIDER: str = "mathpix"
    AI_PROVIDER: str = "openai"
    
    model_config = SettingsConfigDict(env_file=".env", extra="allow")

    @property
    def storage_path(self) -> Path:
        path = Path(self.LOCAL_STORAGE_DIR)
        path.mkdir(parents=True, exist_ok=True)
        (path / "uploads").mkdir(parents=True, exist_ok=True)
        (path / "previews").mkdir(parents=True, exist_ok=True)
        (path / "crops").mkdir(parents=True, exist_ok=True)
        return path

settings = Settings()
