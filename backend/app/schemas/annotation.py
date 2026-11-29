from pydantic import BaseModel, ConfigDict
from typing import Optional, List, Any
from datetime import datetime

class AnnotationCreate(BaseModel):
    page_number: int
    annotation_type: str = "highlight"  # highlight, underline, note
    color: str = "#ffeb3b"
    selected_text: Optional[str] = None
    bounding_box: Optional[Any] = None
    annotation_content: Optional[str] = None

class AnnotationUpdate(BaseModel):
    color: Optional[str] = None
    annotation_content: Optional[str] = None

class AnnotationResponse(BaseModel):
    id: str
    document_id: str
    user_id: Optional[str]
    page_number: int
    annotation_type: str
    color: str
    selected_text: Optional[str]
    bounding_box: Optional[Any]
    annotation_content: Optional[str]
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)

class BookmarkCreate(BaseModel):
    page_number: int
    title: str

class BookmarkResponse(BaseModel):
    id: str
    document_id: str
    page_number: int
    title: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
