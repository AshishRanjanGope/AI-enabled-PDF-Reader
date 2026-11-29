import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, Text, DateTime, ForeignKey, JSON
from sqlalchemy.orm import relationship
from app.database.session import Base

def utc_now():
    return datetime.now(timezone.utc)

class Summary(Base):
    __tablename__ = "summaries"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    document_id = Column(String(36), ForeignKey("documents.id", ondelete="CASCADE"), nullable=False)
    summary_type = Column(String(50), nullable=False)  # full_document, page, chapter, revision_notes
    page_number = Column(Integer, nullable=True)
    title = Column(String(255), nullable=True)
    content = Column(Text, nullable=False)
    key_points = Column(JSON, nullable=True)
    formulas = Column(JSON, nullable=True)
    created_at = Column(DateTime, default=utc_now)

    document = relationship("Document", back_populates="summaries")
