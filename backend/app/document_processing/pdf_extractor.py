import pymupdf as fitz
from typing import Dict, List, Any, Optional
from pathlib import Path
import logging

logger = logging.getLogger(__name__)

class PDFExtractor:
    @staticmethod
    def get_document_info(file_path: str) -> Dict[str, Any]:
        doc = fitz.open(file_path)
        try:
            metadata = doc.metadata or {}
            toc = doc.get_toc()
            page_count = len(doc)
            return {
                "page_count": page_count,
                "title": metadata.get("title") or Path(file_path).name,
                "author": metadata.get("author") or "",
                "subject": metadata.get("subject") or "",
                "toc": [{"level": item[0], "title": item[1], "page": item[2]} for item in toc],
            }
        finally:
            doc.close()

    @staticmethod
    def extract_page_details(file_path: str, page_number: int) -> Dict[str, Any]:
        """
        Extract text, text blocks with bounding boxes, images, and estimate classification.
        page_number is 1-indexed.
        """
        doc = fitz.open(file_path)
        try:
            if page_number < 1 or page_number > len(doc):
                raise ValueError(f"Invalid page number: {page_number}")

            page = doc[page_number - 1]
            rect = page.rect
            text = page.get_text("text") or ""
            blocks_raw = page.get_text("blocks") or []
            images = page.get_images()

            blocks = []
            for b in blocks_raw:
                # b: (x0, y0, x1, y1, text, block_no, block_type)
                # block_type 0 is text, 1 is image
                if len(b) >= 5 and b[4].strip():
                    blocks.append({
                        "bbox": [round(b[0], 2), round(b[1], 2), round(b[2], 2), round(b[3], 2)],
                        "text": b[4].strip(),
                        "type": "text" if (len(b) < 7 or b[6] == 0) else "image"
                    })

            # Classification heuristic:
            # If text length > 50 characters, it is digital text
            # If text length <= 50 and images exist, scanned or visual
            char_count = len(text.strip())
            if char_count > 60:
                classification = "digital"
            elif len(images) > 0 or char_count < 20:
                classification = "scanned"
            else:
                classification = "digital"

            return {
                "page_number": page_number,
                "width": rect.width,
                "height": rect.height,
                "text": text,
                "char_count": char_count,
                "blocks": blocks,
                "image_count": len(images),
                "classification": classification
            }
        finally:
            doc.close()

    @staticmethod
    def extract_all_pages(file_path: str) -> List[Dict[str, Any]]:
        doc = fitz.open(file_path)
        results = []
        try:
            for idx in range(len(doc)):
                results.append(PDFExtractor.extract_page_details(file_path, idx + 1))
            return results
        finally:
            doc.close()

pdf_extractor = PDFExtractor()
