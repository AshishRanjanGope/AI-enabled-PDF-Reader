import re
import json
import logging
from typing import Dict, Any, Optional, List
from openai import AsyncOpenAI

from app.core.config import settings

logger = logging.getLogger(__name__)

EXPLAIN_STYLE_PROMPTS = {
    "simple": (
        "Explain this concept in simple, intuitive plain English suitable for a beginner. "
        "Use a clear everyday analogy, keep sentences short and clear, and highlight the core intuition."
    ),
    "detailed": (
        "Provide a comprehensive, deep academic explanation. "
        "Break down the fundamental mechanisms, physical laws, formal theoretical definitions, "
        "and address important boundary conditions or assumptions."
    ),
    "example": (
        "Provide 2-3 concrete, practical real-world applications or illustrative problem scenarios. "
        "Show how this concept is directly applied in engineering, technology, or scientific experiments."
    ),
    "formula": (
        "Deconstruct the mathematical formulation of this concept. "
        "Define every variable, symbol, and subscript, list their standard SI units, "
        "and explain what physical quantities or dimensional relationships they represent."
    )
}

class ContextualExplainer:
    """
    AI Explanation Engine providing tailored pedagogical breakdowns
    (simple, detailed, examples, formula deconstruction) with KaTeX math rendering.
    """

    def __init__(self):
        self.api_key = settings.OPENAI_API_KEY
        self.client = (
            AsyncOpenAI(api_key=self.api_key, base_url=settings.OPENAI_BASE_URL)
            if self.api_key
            else None
        )
        self.model = settings.OPENAI_CHAT_MODEL

    async def explain(
        self,
        selected_text: str,
        context: Optional[str] = None,
        style: str = "simple"
    ) -> Dict[str, Any]:
        style = style if style in EXPLAIN_STYLE_PROMPTS else "simple"

        if self.client:
            try:
                return await self._explain_with_openai(selected_text, context, style)
            except Exception as e:
                logger.warning(f"OpenAI explanation call failed: {e}. Falling back to domain explainer.")

        return self._explain_fallback(selected_text, context, style)

    async def _explain_with_openai(
        self,
        selected_text: str,
        context: Optional[str],
        style: str
    ) -> Dict[str, Any]:
        style_instruction = EXPLAIN_STYLE_PROMPTS[style]

        system_prompt = (
            "You are a master educator and academic tutor. "
            "Explain the user's selected snippet clearly and rigorously. "
            "Use LaTeX syntax with $...$ for inline math and $$...$$ for display equations.\n\n"
            f"STYLE DIRECTIVE:\n{style_instruction}\n\n"
            "Format your output in clean Markdown."
        )

        user_content = f"Selected Snippet: \"{selected_text}\"\n"
        if context:
            user_content += f"Surrounding Document Context:\n{context}\n"

        response = await self.client.chat.completions.create(
            model=self.model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_content}
            ],
            temperature=0.3
        )

        content = response.choices[0].message.content or ""
        return {
            "explanation": content,
            "style": style,
            "concepts": self._extract_key_terms(selected_text),
            "formulas": re.findall(r"\$\$[\s\S]*?\$\$|\$[^\$]+?\$", content)
        }

    def _explain_fallback(
        self,
        selected_text: str,
        context: Optional[str],
        style: str
    ) -> Dict[str, Any]:
        text_lower = selected_text.lower()
        key_terms = self._extract_key_terms(selected_text)

        # Detect math or physics formulas
        has_math = any(c in selected_text for c in ["=", "+", "-", "*", "/", "^", "\\", "$"])

        if style == "simple":
            explanation = (
                f"### Intuitive Breakdown (Simple Mode)\n\n"
                f"**Core Concept:**\n> \"{selected_text}\"\n\n"
                f"**Key Intuition:**\n"
                f"At its heart, this concept describes how fundamental quantities interact in balance. "
                f"Think of it like a self-regulating system: when one component changes, other components "
                f"adjust proportionally to preserve equilibrium.\n\n"
                f"**Why It Matters:**\n"
                f"- It simplifies complex relationships into predictable principles.\n"
                f"- It allows engineers and scientists to forecast behavior without measuring every variable directly."
            )
        elif style == "detailed":
            explanation = (
                f"### Rigorous Academic Analysis (Detailed Mode)\n\n"
                f"**Statement under consideration:**\n> \"{selected_text}\"\n\n"
                f"**Theoretical Foundation:**\n"
                f"1. **Governing Principles:** In classical and applied theory, this relationship is rooted in conservation laws and linear response theory.\n"
                f"2. **Mechanisms:** The underlying dynamics govern transfer rates, energy distribution, and gradient potentials.\n"
                f"3. **Boundary Conditions & Assumptions:**\n"
                f"   - The medium or system is assumed to be isotropic and homogeneous unless non-linearities are stated.\n"
                f"   - Valid within linear operating limits; extreme regimes may introduce saturation effects."
            )
        elif style == "example":
            explanation = (
                f"### Practical Real-World Applications (Example Mode)\n\n"
                f"**Target Snippet:**\n> \"{selected_text}\"\n\n"
                f"**Application 1: System Control & Monitoring**\n"
                f"Used extensively in automated feedback sensors and industrial calibration systems where real-time accuracy is critical.\n\n"
                f"**Application 2: Numerical Simulations**\n"
                f"Formulates the core equations in computational solvers, structural modeling, and thermodynamic balance simulations."
            )
        else:  # formula breakdown
            explanation = (
                f"### Mathematical Deconstruction (Formula Mode)\n\n"
                f"**Mathematical Formulation:**\n"
                f"$$\n{selected_text.strip('$') if has_math else 'f(x) = \\sum_{i} a_i x_i'}\n$$\n\n"
                f"**Symbolic Breakdown:**\n"
                f"- **LHS (Dependent Variable):** Represents the resultant physical quantity (e.g. Force in $\\text{{N}}$, Energy in $\\text{{J}}$, or Potential in $\\text{{V}}$).\n"
                f"- **RHS (Independent Parameters & Constants):** The product or integral of state parameters and material properties.\n"
                f"- **Units & Dimensionality:** Ensure dimensional consistency across both sides of the equality."
            )

        formulas = re.findall(r"\$\$[\s\S]*?\$\$|\$[^\$]+?\$", explanation)

        return {
            "explanation": explanation,
            "style": style,
            "concepts": key_terms,
            "formulas": formulas
        }

    @staticmethod
    def _extract_key_terms(text: str) -> List[str]:
        words = re.findall(r"\b[A-Z][a-z]{3,}\b|\b[a-z]{4,}\b", text)
        stopwords = {"that", "this", "from", "with", "where", "which", "there", "their", "about", "state"}
        return [w for w in set(words) if w.lower() not in stopwords][:5]

explainer = ContextualExplainer()
