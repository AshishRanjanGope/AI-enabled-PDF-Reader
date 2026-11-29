from pydantic import BaseModel
from typing import Optional, List, Dict, Any

class OCRRequest(BaseModel):
    provider: Optional[str] = None  # mathpix, vision, mock

class OCRResponse(BaseModel):
    document_id: str
    page_number: int
    provider: str
    extracted_text: str
    latex_equations: List[str] = []
    confidence: float
    is_uncertain: bool
    warning_message: Optional[str] = None

class PageCorrectionRequest(BaseModel):
    corrected_text: str

class ProcessingStatusResponse(BaseModel):
    document_id: str
    processing_status: str
    ocr_status: str
    document_type: str
    page_count: int
    pages_requiring_ocr: List[int] = []
    classified_pages: List[Dict[str, Any]] = []

class PageDetailResponse(BaseModel):
    id: str
    document_id: str
    page_number: int
    extracted_text: Optional[str] = ""
    original_page_image_path: Optional[str] = None
    extraction_method: str
    ocr_confidence: Optional[float] = 1.0
    classification: str
    processing_status: str
    equations: List[Dict[str, Any]] = []
