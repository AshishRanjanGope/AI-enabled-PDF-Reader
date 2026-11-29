from pydantic import BaseModel, ConfigDict
from typing import Optional, List, Any
from datetime import datetime

class SummaryRequest(BaseModel):
    summary_type: str = "full_document"  # full_document, page, chapter, revision_notes
    page_number: Optional[int] = None

class SummaryResponse(BaseModel):
    id: str
    document_id: str
    summary_type: str
    page_number: Optional[int] = None
    title: Optional[str] = None
    content: str
    key_points: Optional[List[str]] = None
    formulas: Optional[List[str]] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
