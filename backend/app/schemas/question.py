from pydantic import BaseModel, ConfigDict
from typing import Optional, List, Any
from datetime import datetime

class SolutionResponse(BaseModel):
    id: str
    question_id: str
    explanation_style: str
    answer_content: str
    sympy_verification: Optional[Any] = None
    status: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

class QuestionResponse(BaseModel):
    id: str
    document_id: str
    question_number: str
    parent_question_id: Optional[str] = None
    question_text: str
    question_type: str
    page_number: int
    bounding_box: Optional[Any] = None
    confidence: Optional[float] = 1.0
    created_at: datetime
    solutions: List[SolutionResponse] = []

    model_config = ConfigDict(from_attributes=True)

class QuestionSolveRequest(BaseModel):
    explanation_style: Optional[str] = "step_by_step"  # simple, detailed, exam_oriented, step_by_step, short

class QuestionUpdate(BaseModel):
    question_text: Optional[str] = None
    question_type: Optional[str] = None
    question_number: Optional[str] = None
