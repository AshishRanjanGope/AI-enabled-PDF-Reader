import re
import logging
from typing import List, Dict, Any, Optional
from pydantic import BaseModel

logger = logging.getLogger(__name__)

class ChunkItem(BaseModel):
    page_number: int
    content: str
    section_title: Optional[str] = None
    chunk_index: int
    metadata: Dict[str, Any] = {}

class DocumentChunker:
    """
    Intelligent document chunker that respects equation boundaries ($...$ and $$...$$),
    retains section headers, and tracks page metadata for precision RAG citations.
    """

    def __init__(self, target_chunk_size: int = 1200, overlap_size: int = 200):
        self.target_chunk_size = target_chunk_size
        self.overlap_size = overlap_size

    def chunk_document(self, pages: List[Dict[str, Any]]) -> List[ChunkItem]:
        """
        Chunks a list of pages:
        pages: [{ "page_number": int, "text": str }]
        """
        chunks: List[ChunkItem] = []
        current_section = "Introduction / Overview"
        global_chunk_idx = 0

        heading_pattern = re.compile(r"^(?:[A-Z0-9\.\-\s]{3,40}|#{1,4}\s+.*)$", re.MULTILINE)

        for page in pages:
            page_num = page.get("page_number", 1)
            raw_text = page.get("text", "") or ""
            
            if not raw_text.strip():
                continue

            # Split into semantic paragraphs while preserving LaTeX equations intact
            paragraphs = self._split_into_paragraphs(raw_text)

            current_chunk_text = ""
            for para in paragraphs:
                para_stripped = para.strip()
                if not para_stripped:
                    continue

                # Detect potential section headers
                if len(para_stripped) < 80 and heading_pattern.match(para_stripped):
                    current_section = para_stripped.replace("#", "").strip()

                if len(current_chunk_text) + len(para_stripped) > self.target_chunk_size and current_chunk_text:
                    # Save accumulated chunk
                    has_math = ("$" in current_chunk_text) or ("\\frac" in current_chunk_text)
                    chunks.append(
                        ChunkItem(
                            page_number=page_num,
                            content=current_chunk_text.strip(),
                            section_title=current_section,
                            chunk_index=global_chunk_idx,
                            metadata={"has_math": has_math, "char_length": len(current_chunk_text)}
                        )
                    )
                    global_chunk_idx += 1

                    # Apply overlap: keep the tail of the current chunk
                    if self.overlap_size > 0 and len(current_chunk_text) > self.overlap_size:
                        current_chunk_text = current_chunk_text[-self.overlap_size:] + "\n" + para_stripped
                    else:
                        current_chunk_text = para_stripped
                else:
                    if current_chunk_text:
                        current_chunk_text += "\n\n" + para_stripped
                    else:
                        current_chunk_text = para_stripped

            # Emit remaining content on page
            if current_chunk_text.strip():
                has_math = ("$" in current_chunk_text) or ("\\frac" in current_chunk_text)
                chunks.append(
                    ChunkItem(
                        page_number=page_num,
                        content=current_chunk_text.strip(),
                        section_title=current_section,
                        chunk_index=global_chunk_idx,
                        metadata={"has_math": has_math, "char_length": len(current_chunk_text)}
                    )
                )
                global_chunk_idx += 1

        return chunks

    def _split_into_paragraphs(self, text: str) -> List[str]:
        """
        Splits text on double newlines while guarding display math blocks ($$...$$)
        from being split in half.
        """
        # Protect $$...$$ blocks
        math_blocks = []
        def replace_math(match):
            math_blocks.append(match.group(0))
            return f"__MATH_BLOCK_{len(math_blocks)-1}__"

        protected_text = re.sub(r"\$\$[\s\S]*?\$\$", replace_math, text)

        # Split on double newline or newline before bullet points
        raw_paras = re.split(r"\n\s*\n", protected_text)

        # Restore math blocks
        restored = []
        for p in raw_paras:
            for idx, mb in enumerate(math_blocks):
                p = p.replace(f"__MATH_BLOCK_{idx}__", mb)
            restored.append(p)

        return restored

chunker = DocumentChunker()
