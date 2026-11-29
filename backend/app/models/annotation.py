import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, Text, DateTime, ForeignKey, JSON
from sqlalchemy.orm import relationship
from app.database.session import Base

def utc_now():
    return datetime.now(timezone.utc)

class Annotation(Base):
    __tablename__ = "annotations"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    document_id = Column(String(36), ForeignKey("documents.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(String(36), default="default-user")
    page_number = Column(Integer, nullable=False)
    annotation_type = Column(String(50), default="highlight")  # highlight, underline, note
    color = Column(String(20), default="#ffeb3b")
    selected_text = Column(Text, nullable=True)
    bounding_box = Column(JSON, nullable=True)  # [{x0, y0, x1, y1}]
    annotation_content = Column(Text, nullable=True)  # note text
    created_at = Column(DateTime, default=utc_now)
    updated_at = Column(DateTime, default=utc_now, onupdate=utc_now)

    document = relationship("Document", back_populates="annotations")

class Bookmark(Base):
    __tablename__ = "bookmarks"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    document_id = Column(String(36), ForeignKey("documents.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(String(36), default="default-user")
    page_number = Column(Integer, nullable=False)
    title = Column(String(255), nullable=False)
    created_at = Column(DateTime, default=utc_now)

    document = relationship("Document", back_populates="bookmarks")
