from pydantic import BaseModel, ConfigDict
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
    style: Optional[str] = "simple"  # simple, expand, example, summarize
