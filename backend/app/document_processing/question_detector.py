import re
import uuid
import logging
from typing import List, Dict, Any, Optional
from pydantic import BaseModel, Field
from app.core.config import settings

logger = logging.getLogger(__name__)

class DetectedQuestionItem(BaseModel):
    question_number: str
    question_text: str
    question_type: str = "theory"  # theory, numerical, derivation, mcq, circuit, diagram
    page_number: int
    parent_question_number: Optional[str] = None
    bounding_box: Optional[List[float]] = None
    confidence: float = 1.0

class QuestionDetector:
    # Regex patterns for question headers
    MAIN_QUESTION_PATTERNS = [
        r"^(?:Question|Q\.?|Problem)\s*(\d+[a-zA-Z]?)\s*[:\.\-\)]\s*(.*)",
        r"^(\d{1,3})\s*[\.\-\)]\s+([A-Z].*)",
        r"^\((\d{1,3})\)\s*([A-Z].*)",
    ]

    SUBQUESTION_PATTERNS = [
        r"^\(([a-zA-Z]|[ivxIVX]+)\)\s*(.*)",
        r"^([a-zA-Z]|[ivxIVX]+)\)\s*(.*)",
        r"^([a-zA-Z])\.\s*(.*)",
    ]

    @staticmethod
    def classify_question_type(text: str) -> str:
        text_lower = text.lower()

        # Check for multiple choice questions
        if re.search(r"\([A-D]\)|\b[A-D]\)\s+[A-Za-z]", text):
            return "mcq"

        # Check for circuit / diagram questions
        if any(w in text_lower for w in ["circuit", "schematic", "refer to figure", "shown in fig", "diagram", "waveform"]):
            return "circuit"

        # Check for derivations
        if any(w in text_lower for w in ["derive", "derivation", "prove that", "show that", "obtain an expression"]):
            return "derivation"

        # Check for numericals (calculate, find, evaluate, numbers with units)
        if any(w in text_lower for w in ["calculate", "determine the value", "find the", "compute", "evaluate"]):
            return "numerical"
        if re.search(r"\b\d+(\.\d+)?\s*(v|v1|v2|a|hz|w|kw|m|cm|mm|ohm|rad|rpm|turns|sec|s)\b", text_lower):
            return "numerical"

        return "theory"

    @classmethod
    def detect_questions_heuristic(cls, pages: List[Dict[str, Any]]) -> List[DetectedQuestionItem]:
        """
        Extracts questions using layout and text pattern analysis across document pages.
        """
        detected: List[DetectedQuestionItem] = []
        current_main_q: Optional[DetectedQuestionItem] = None

        for page in pages:
            page_num = page.get("page_number", 1)
            blocks = page.get("blocks", [])

            for block in blocks:
                text = block.get("text", "").strip()
                bbox = block.get("bbox")
                lines = [l.strip() for l in text.split("\n") if l.strip()]

                for line in lines:
                    # 1. Try matching main question
                    matched_main = False
                    for pattern in cls.MAIN_QUESTION_PATTERNS:
                        m = re.match(pattern, line, re.IGNORECASE)
                        if m:
                            q_num = m.group(1).strip()
                            q_text = m.group(2).strip()
                            if len(q_text) < 5 and len(lines) > 1:
                                # Next lines might be part of the question
                                q_text = " ".join(lines[lines.index(line):])
                                q_text = re.sub(pattern, "", q_text, count=1, flags=re.IGNORECASE).strip()

                            q_type = cls.classify_question_type(q_text)
                            item = DetectedQuestionItem(
                                question_number=q_num,
                                question_text=q_text,
                                question_type=q_type,
                                page_number=page_num,
                                bounding_box=bbox,
                                confidence=0.92
                            )
                            detected.append(item)
                            current_main_q = item
                            matched_main = True
                            break

                    if matched_main:
                        continue

                    # 2. Try matching subquestion if within a main question context
                    if current_main_q is not None:
                        for sub_pat in cls.SUBQUESTION_PATTERNS:
                            sm = re.match(sub_pat, line)
                            if sm:
                                sub_num = f"{current_main_q.question_number}({sm.group(1).strip()})"
                                sub_text = sm.group(2).strip()
                                sub_type = cls.classify_question_type(sub_text)
                                sub_item = DetectedQuestionItem(
                                    question_number=sub_num,
                                    question_text=sub_text,
                                    question_type=sub_type,
                                    page_number=page_num,
                                    parent_question_number=current_main_q.question_number,
                                    bounding_box=bbox,
                                    confidence=0.88
                                )
                                detected.append(sub_item)
                                break

        # Deduplicate by question_number and page_number
        unique_detected = []
        seen = set()
        for d in detected:
            key = (d.question_number, d.page_number)
            if key not in seen:
                seen.add(key)
                unique_detected.append(d)

        return unique_detected

    @classmethod
    async def detect_questions_llm(cls, pages: List[Dict[str, Any]]) -> List[DetectedQuestionItem]:
        """
        Uses OpenAI LLM with structured outputs to parse and extract questions when API key is configured.
        Falls back seamlessly to heuristic detector if API key is absent or on error.
        """
        if not settings.OPENAI_API_KEY:
            return cls.detect_questions_heuristic(pages)

        try:
            from openai import AsyncOpenAI
            client = AsyncOpenAI(api_key=settings.OPENAI_API_KEY)

            # Build condensed page text representation
            doc_context = ""
            for p in pages:
                doc_context += f"--- Page {p.get('page_number')} ---\n{p.get('text', '')}\n\n"

            prompt = (
                "You are an expert exam paper and question detection engine. "
                "Analyze the following document pages and extract ALL questions, sub-questions, and numerical problems. "
                "Classify each question into one of: 'theory', 'numerical', 'derivation', 'mcq', 'circuit', 'diagram'. "
                "Preserve question numbering (e.g. 1, 2(a), 3) and page numbers. "
                "Return pure JSON format: {\"questions\": [{\"question_number\": \"1\", \"question_text\": \"...\", \"question_type\": \"theory\", \"page_number\": 1}]}"
            )

            response = await client.chat.completions.create(
                model=settings.OPENAI_CHAT_MODEL,
                messages=[
                    {"role": "system", "content": prompt},
                    {"role": "user", "content": doc_context[:12000]}
                ],
                response_format={"type": "json_object"},
                temperature=0.1
            )

            import json
            raw_content = response.choices[0].message.content or "{}"
            parsed = json.loads(raw_content)
            q_list = parsed.get("questions", [])

            items = []
            for q in q_list:
                items.append(DetectedQuestionItem(
                    question_number=str(q.get("question_number", "1")),
                    question_text=q.get("question_text", ""),
                    question_type=q.get("question_type", "theory"),
                    page_number=int(q.get("page_number", 1)),
                    confidence=0.96
                ))

            return items if items else cls.detect_questions_heuristic(pages)
        except Exception as e:
            logger.warning(f"LLM question detection failed ({e}), falling back to layout heuristic detector.")
            return cls.detect_questions_heuristic(pages)

question_detector = QuestionDetector()
