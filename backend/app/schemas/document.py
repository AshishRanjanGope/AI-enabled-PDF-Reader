from pydantic import BaseModel, ConfigDict
from typing import Optional, List, Any
from datetime import datetime

class DocumentBase(BaseModel):
    title: str
    file_name: str
    file_size: int

class DocumentCreate(DocumentBase):
    pass

class DocumentPageResponse(BaseModel):
    id: str
    page_number: int
    extracted_text: Optional[str] = ""
    original_page_image_path: Optional[str] = None
    extraction_method: str
    ocr_confidence: Optional[float] = 1.0
    classification: str
    processing_status: str

    model_config = ConfigDict(from_attributes=True)

class DocumentResponse(DocumentBase):
    id: str
    user_id: Optional[str]
    storage_path: str
    page_count: int
    processing_status: str
    ocr_status: str
    document_type: str
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)

class DocumentDetailResponse(DocumentResponse):
    pages: List[DocumentPageResponse] = []

    model_config = ConfigDict(from_attributes=True)
