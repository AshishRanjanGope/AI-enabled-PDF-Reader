import pymupdf as fitz
from typing import Dict, List, Any
from pathlib import Path

class PageClassificationResult:
    def __init__(
        self,
        page_number: int,
        classification: str,
        text_char_count: int,
        image_count: int,
        image_coverage_ratio: float,
        requires_ocr: bool,
        details: Dict[str, Any]
    ):
        self.page_number = page_number
        self.classification = classification  # digital, scanned, handwritten, mixed
        self.text_char_count = text_char_count
        self.image_count = image_count
        self.image_coverage_ratio = image_coverage_ratio
        self.requires_ocr = requires_ocr
        self.details = details

    def to_dict(self) -> Dict[str, Any]:
        return {
            "page_number": self.page_number,
            "classification": self.classification,
            "text_char_count": self.text_char_count,
            "image_count": self.image_count,
            "image_coverage_ratio": round(self.image_coverage_ratio, 3),
            "requires_ocr": self.requires_ocr,
            "details": self.details,
        }

class PDFClassifier:
    @staticmethod
    def classify_page(page: fitz.Page, page_number: int) -> PageClassificationResult:
        rect = page.rect
        page_area = max(1.0, rect.width * rect.height)
        
        # 1. Extract digital text
        text = page.get_text("text").strip()
        char_count = len(text)
        
        # 2. Check images and calculate area coverage
        image_list = page.get_images(full=True)
        total_image_area = 0.0
        
        for img_info in image_list:
            xref = img_info[0]
            # Try to get image bbox on page
            for rect_img in page.get_image_rects(xref):
                total_image_area += (rect_img.width * rect_img.height)
                
        image_coverage_ratio = min(1.0, total_image_area / page_area)
        
        # 3. Analyze fonts
        font_list = page.get_fonts()
        has_embedded_fonts = len(font_list) > 0
        
        # 4. Classification logic
        if char_count > 120 and image_coverage_ratio < 0.4:
            classification = "digital"
            requires_ocr = False
        elif char_count > 60 and image_coverage_ratio >= 0.35:
            classification = "mixed"
            requires_ocr = True  # Scanned diagrams or embedded formulas may benefit from OCR
        elif char_count <= 40 and (len(image_list) > 0 or image_coverage_ratio > 0.4):
            classification = "scanned"
            requires_ocr = True
        elif char_count == 0:
            classification = "scanned"
            requires_ocr = True
        else:
            classification = "digital"
            requires_ocr = False

        details = {
            "font_count": len(font_list),
            "has_embedded_fonts": has_embedded_fonts,
            "page_width": rect.width,
            "page_height": rect.height,
        }

        return PageClassificationResult(
            page_number=page_number,
            classification=classification,
            text_char_count=char_count,
            image_count=len(image_list),
            image_coverage_ratio=image_coverage_ratio,
            requires_ocr=requires_ocr,
            details=details
        )

    @staticmethod
    def classify_document(file_path: str) -> Dict[str, Any]:
        doc = fitz.open(file_path)
        try:
            page_results: List[PageClassificationResult] = []
            for idx in range(len(doc)):
                res = PDFClassifier.classify_page(doc[idx], idx + 1)
                page_results.append(res)

            # Determine overall document classification
            classifications = [p.classification for p in page_results]
            if all(c == "digital" for c in classifications):
                overall = "digital"
            elif all(c == "scanned" for c in classifications):
                overall = "scanned"
            else:
                overall = "mixed"

            pages_requiring_ocr = [p.page_number for p in page_results if p.requires_ocr]

            return {
                "overall_classification": overall,
                "total_pages": len(doc),
                "pages_requiring_ocr": pages_requiring_ocr,
                "pages": [p.to_dict() for p in page_results]
            }
        finally:
            doc.close()

pdf_classifier = PDFClassifier()
