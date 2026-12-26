from pydantic import BaseModel, ConfigDict, Field
from typing import Optional, List, Any
from datetime import datetime

class MessageCreate(BaseModel):
    content: str

class MessageResponse(BaseModel):
    id: str
    conversation_id: str
    role: str
    content: str
    citations: Optional[List[Any]] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

class ConversationResponse(BaseModel):
    id: str
    document_id: str
    title: str
    created_at: datetime
    messages: List[MessageResponse] = []

    model_config = ConfigDict(from_attributes=True)

class ExplainRequest(BaseModel):
    selected_text: str
    context: Optional[str] = None
    style: Optional[str] = "simple"  # simple, detailed, example, formula

class ExplainResponse(BaseModel):
    explanation: str
    style: str
    concepts: List[str] = []
    formulas: List[str] = []

class ChatCitation(BaseModel):
    page_number: int
    snippet: str
    relevance: float
    section_title: Optional[str] = None

class ChatRequest(BaseModel):
    message: str = Field(min_length=1, pattern=r"\S")
    conversation_id: Optional[str] = None

class ChatResponse(BaseModel):
    conversation_id: str
    answer: str
    citations: List[ChatCitation] = []
    grounded: bool = True
