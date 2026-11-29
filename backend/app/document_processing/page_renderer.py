import pymupdf as fitz
from pathlib import Path
from typing import Optional
from app.core.config import settings
import logging

logger = logging.getLogger(__name__)

class PageRenderer:
    @staticmethod
    def render_page_image(file_path: str, page_number: int, dpi: int = 150) -> str:
        """
        Renders a given page (1-indexed) to a PNG file in storage/previews.
        Returns the absolute path to the generated image file.
        """
        doc = fitz.open(file_path)
        try:
            if page_number < 1 or page_number > len(doc):
                raise ValueError(f"Page {page_number} out of range (1..{len(doc)})")

            page = doc[page_number - 1]
            zoom = dpi / 72.0
            mat = fitz.Matrix(zoom, zoom)
            pix = page.get_pixmap(matrix=mat, alpha=False)

            doc_stem = Path(file_path).stem
            output_dir = settings.storage_path / "previews"
            output_path = output_dir / f"{doc_stem}_page_{page_number}.png"
            pix.save(str(output_path))
            return str(output_path)
        finally:
            doc.close()

    @staticmethod
    def render_crop_image(file_path: str, page_number: int, bbox: list, dpi: int = 200) -> str:
        """
        Crops a region [x0, y0, x1, y1] on a page and saves as PNG.
        """
        doc = fitz.open(file_path)
        try:
            page = doc[page_number - 1]
            rect = fitz.Rect(bbox[0], bbox[1], bbox[2], bbox[3])
            zoom = dpi / 72.0
            mat = fitz.Matrix(zoom, zoom)
            pix = page.get_pixmap(matrix=mat, clip=rect, alpha=False)

            doc_stem = Path(file_path).stem
            output_dir = settings.storage_path / "crops"
            crop_name = f"{doc_stem}_p{page_number}_{int(bbox[0])}_{int(bbox[1])}.png"
            output_path = output_dir / crop_name
            pix.save(str(output_path))
            return str(output_path)
        finally:
            doc.close()

page_renderer = PageRenderer()
