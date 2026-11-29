import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, Float, Text, DateTime, ForeignKey, JSON
from sqlalchemy.orm import relationship
from app.database.session import Base

def utc_now():
    return datetime.now(timezone.utc)

class DetectedQuestion(Base):
    __tablename__ = "detected_questions"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    document_id = Column(String(36), ForeignKey("documents.id", ondelete="CASCADE"), nullable=False)
    question_number = Column(String(50), nullable=False)
    parent_question_id = Column(String(36), nullable=True)
    question_text = Column(Text, nullable=False)
    question_type = Column(String(50), default="theory")  # theory, numerical, derivation, mcq, circuit, diagram
    page_number = Column(Integer, nullable=False)
    bounding_box = Column(JSON, nullable=True)  # [x0, y0, x1, y1]
    confidence = Column(Float, default=1.0)
    created_at = Column(DateTime, default=utc_now)

    document = relationship("Document", back_populates="questions")
    solutions = relationship("Solution", back_populates="question", cascade="all, delete-orphan")

class Solution(Base):
    __tablename__ = "solutions"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    question_id = Column(String(36), ForeignKey("detected_questions.id", ondelete="CASCADE"), nullable=False)
    explanation_style = Column(String(50), default="step_by_step")  # simple, detailed, exam_oriented, step_by_step, short
    answer_content = Column(Text, nullable=False)
    sympy_verification = Column(JSON, nullable=True)
    status = Column(String(50), default="completed")
    created_at = Column(DateTime, default=utc_now)

    question = relationship("DetectedQuestion", back_populates="solutions")
