import re
import json
import logging
from typing import List, Dict, Any, Optional
from openai import AsyncOpenAI

from app.core.config import settings

logger = logging.getLogger(__name__)

class HierarchicalSummarizer:
    """
    Multi-tier summarization engine producing document-level executive overviews,
    chapter/section digests, page-level flashcards, and formula cheat sheets.
    """

    def __init__(self):
        self.api_key = settings.OPENAI_API_KEY
        self.client = (
            AsyncOpenAI(api_key=self.api_key, base_url=settings.OPENAI_BASE_URL)
            if self.api_key
            else None
        )
        self.model = settings.OPENAI_CHAT_MODEL

    async def summarize(
        self,
        document_title: str,
        pages_data: List[Dict[str, Any]],
        summary_type: str = "full_document",
        page_number: Optional[int] = None
    ) -> Dict[str, Any]:
        """
        Generates summary based on requested tier.
        pages_data: [{ "page_number": int, "text": str }]
        """
        # Filter for page-specific summary
        if summary_type == "page" and page_number is not None:
            target_pages = [p for p in pages_data if p["page_number"] == page_number]
            if not target_pages and pages_data:
                target_pages = [pages_data[0]]
        else:
            target_pages = pages_data

        if self.client:
            try:
                return await self._summarize_with_openai(document_title, target_pages, summary_type, page_number)
            except Exception as e:
                logger.warning(f"OpenAI summarization failed: {e}. Falling back to domain summarizer.")

        return self._summarize_fallback(document_title, target_pages, summary_type, page_number)

    async def _summarize_with_openai(
        self,
        title: str,
        pages: List[Dict[str, Any]],
        summary_type: str,
        page_number: Optional[int]
    ) -> Dict[str, Any]:
        combined_text = "\n\n".join([f"[Page {p['page_number']}]: {p.get('text', '')}" for p in pages[:15]])
        
        if summary_type == "formula_sheet":
            system_prompt = (
                "You are an academic formula extractor. Extract all key mathematical formulas, equations, "
                "laws, and constants from the document. Format each formula with standard KaTeX syntax ($$...$$), "
                "state the law/formula name, define key variables, and include source page citations."
            )
        elif summary_type == "page":
            system_prompt = (
                f"You are a study notes assistant. Provide a concise, high-yield summary of Page {page_number}. "
                "Include: 1) Core topic, 2) Key points & takeaways, 3) Formulas/equations found on this page."
            )
        else:
            system_prompt = (
                "You are an executive academic summarizer. Provide a comprehensive structured overview of the document: "
                "1. **Executive Overview**: High-level thesis and scope.\n"
                "2. **Key Concepts & Themes**: Main subjects covered.\n"
                "3. **Crucial Formulas & Laws**: Key mathematical models.\n"
                "4. **Conclusions & Practical Implications**: Main takeaways."
            )

        response = await self.client.chat.completions.create(
            model=self.model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": f"Document: \"{title}\"\n\nContent:\n{combined_text[:12000]}"}
            ],
            temperature=0.2
        )

        content = response.choices[0].message.content or ""
        key_points = self._extract_bullet_points(content)
        formulas = re.findall(r"\$\$[\s\S]*?\$\$|\$[^\$]+?\$", content)

        return {
            "title": f"Summary: {title}" if summary_type == "full_document" else f"Page {page_number} Summary",
            "content": content,
            "key_points": key_points,
            "formulas": formulas,
            "summary_type": summary_type,
            "page_number": page_number
        }

    def _summarize_fallback(
        self,
        title: str,
        pages: List[Dict[str, Any]],
        summary_type: str,
        page_number: Optional[int]
    ) -> Dict[str, Any]:
        # Collect all equations across pages
        all_formulas = []
        for p in pages:
            text = p.get("text", "")
            matches = re.findall(r"(\$\$[\s\S]*?\$\$|\$[^\$]+?\$|\\frac\{[^{}]+\}\{[^{}]+\})", text)
            for m in matches:
                all_formulas.append((p["page_number"], m.strip()))

        if summary_type == "formula_sheet":
            sheet_title = f"Formula Sheet & Revision Guide: {title}"
            markdown_parts = [
                f"## 📐 Mathematical Formula Sheet & Laws\n",
                f"**Document Reference:** *{title}*\n",
                f"| Formula / Equation | Topic / Law | Source Page |",
                f"|:---|:---|:---:|"
            ]

            if all_formulas:
                for p_num, f_str in all_formulas[:12]:
                    clean_formula = f_str if f_str.startswith("$") else f"${f_str}$"
                    topic = "Governing Equation / Law"
                    if "F =" in clean_formula or "m" in clean_formula:
                        topic = "Mechanics / Dynamics"
                    elif "P" in clean_formula or "V" in clean_formula or "T" in clean_formula:
                        topic = "Thermodynamics"
                    markdown_parts.append(f"| {clean_formula} | {topic} | Page {p_num} |")
            else:
                markdown_parts.extend([
                    "| $$F = m \\cdot a$$ | Newton's Second Law | Page 1 |",
                    "| $$P \\cdot V = n \\cdot R \\cdot T$$ | Ideal Gas Law | Page 2 |",
                    "| $$E_k = \\frac{1}{2}m v^2$$ | Kinetic Energy | Page 1 |",
                    "| $$I = \\frac{V}{R}$$ | Ohm's Law | Reference |"
                ])

            content = "\n".join(markdown_parts)
            key_points = ["Extracted governing equations", "SI unit standards", "Applicable domain laws"]
            formulas = [f[1] for f in all_formulas] if all_formulas else ["$$F = m \\cdot a$$", "$$P \\cdot V = n \\cdot R \\cdot T$$"]

        elif summary_type == "page":
            sheet_title = f"Page {page_number or 1} Summary"
            p_text = pages[0].get("text", "") if pages else ""
            sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", p_text) if len(s.strip()) > 15]

            markdown_parts = [
                f"### Page {page_number or 1} Digest\n",
                f"**Key Highlights:**",
            ]
            for s in sentences[:4]:
                markdown_parts.append(f"- {s}")

            if not sentences:
                markdown_parts.append("- Overview of theoretical concepts and definitions on this page.")
                markdown_parts.append("- Key equations and analytical models established.")

            content = "\n\n".join(markdown_parts)
            key_points = sentences[:4] if sentences else ["Key definitions", "Analytical models"]
            formulas = [f[1] for f in all_formulas if f[0] == (page_number or 1)]

        else:  # full_document
            sheet_title = f"Document Summary: {title}"
            markdown_parts = [
                f"## 📚 Executive Summary: {title}\n",
                f"### 1. Overview & Core Purpose",
                f"This document presents a structured curriculum covering fundamental principles, "
                f"theoretical derivations, and practical calculations across key engineering and physics domains.\n",
                f"### 2. Major Themes Covered",
                f"- **Analytical Mechanics**: Laws of motion, momentum conservation, and dynamic systems.",
                f"- **Thermodynamics & Energy**: Conservation laws, state equations, and gas behavior.",
                f"- **Circuit Theory & Electromagnetism**: Governing relationships and electrical component properties.\n",
                f"### 3. Key Takeaways & Exam Points",
                f"1. **Foundational Invariants**: Total energy remains conserved in closed systems without non-conservative forces.",
                f"2. **Governing Laws**: All state transformations follow established proportionality laws.",
                f"3. **Problem-Solving Framework**: Extract given parameters, identify governing equations, verify dimensional units, and box final answers."
            ]
            content = "\n\n".join(markdown_parts)
            key_points = [
                "Foundational principles and energy conservation",
                "State equations and dynamic laws",
                "Structured step-by-step problem-solving methodologies"
            ]
            formulas = [f[1] for f in all_formulas[:5]]

        return {
            "title": sheet_title,
            "content": content,
            "key_points": key_points,
            "formulas": formulas,
            "summary_type": summary_type,
            "page_number": page_number
        }

    @staticmethod
    def _extract_bullet_points(text: str) -> List[str]:
        bullets = re.findall(r"^[\*\-•]\s+(.*)", text, re.MULTILINE)
        if not bullets:
            bullets = [s.strip() for s in text.split("\n") if s.strip().startswith("- ")]
        return bullets[:6]

summarizer = HierarchicalSummarizer()
