import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, Float, Text, DateTime, ForeignKey, JSON
from sqlalchemy.orm import relationship
from app.database.session import Base

def utc_now():
    return datetime.now(timezone.utc)

class Document(Base):
    __tablename__ = "documents"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), nullable=True, default="default-user")
    title = Column(String(255), nullable=False)
    file_name = Column(String(255), nullable=False)
    file_size = Column(Integer, nullable=False)
    storage_path = Column(String(512), nullable=False)
    page_count = Column(Integer, default=0)
    processing_status = Column(String(50), default="uploaded")  # uploaded, extracting, completed, failed
    ocr_status = Column(String(50), default="none")  # none, queued, completed, failed
    document_type = Column(String(50), default="digital")  # digital, scanned, handwritten, mixed
    created_at = Column(DateTime, default=utc_now)
    updated_at = Column(DateTime, default=utc_now, onupdate=utc_now)

    pages = relationship("DocumentPage", back_populates="document", cascade="all, delete-orphan")
    chunks = relationship("DocumentChunk", back_populates="document", cascade="all, delete-orphan")
    questions = relationship("DetectedQuestion", back_populates="document", cascade="all, delete-orphan")
    annotations = relationship("Annotation", back_populates="document", cascade="all, delete-orphan")
    bookmarks = relationship("Bookmark", back_populates="document", cascade="all, delete-orphan")
    conversations = relationship("Conversation", back_populates="document", cascade="all, delete-orphan")
    summaries = relationship("Summary", back_populates="document", cascade="all, delete-orphan")

class DocumentPage(Base):
    __tablename__ = "document_pages"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    document_id = Column(String(36), ForeignKey("documents.id", ondelete="CASCADE"), nullable=False)
    page_number = Column(Integer, nullable=False)
    extracted_text = Column(Text, nullable=True, default="")
    original_page_image_path = Column(String(512), nullable=True)
    extraction_method = Column(String(50), default="digital")  # digital, ocr_mathpix, ocr_vision
    ocr_confidence = Column(Float, nullable=True, default=1.0)
    classification = Column(String(50), default="digital")  # digital, scanned, handwritten
    processing_status = Column(String(50), default="completed")

    document = relationship("Document", back_populates="pages")
    elements = relationship("DocumentElement", back_populates="page", cascade="all, delete-orphan")

class DocumentElement(Base):
    __tablename__ = "document_elements"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    page_id = Column(String(36), ForeignKey("document_pages.id", ondelete="CASCADE"), nullable=False)
    element_type = Column(String(50), nullable=False)  # heading, paragraph, equation, table, image
    content = Column(Text, nullable=False)
    bounding_box = Column(JSON, nullable=True)  # [x0, y0, x1, y1]
    confidence = Column(Float, default=1.0)
    extra_metadata = Column(JSON, nullable=True)

    page = relationship("DocumentPage", back_populates="elements")

class DocumentChunk(Base):
    __tablename__ = "document_chunks"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    document_id = Column(String(36), ForeignKey("documents.id", ondelete="CASCADE"), nullable=False)
    page_number = Column(Integer, nullable=False)
    content = Column(Text, nullable=False)
    section_title = Column(String(255), nullable=True)
    embedding = Column(JSON, nullable=True)  # JSON-encoded array for sqlite, or pgvector
    extra_metadata = Column(JSON, nullable=True)

    document = relationship("Document", back_populates="chunks")
