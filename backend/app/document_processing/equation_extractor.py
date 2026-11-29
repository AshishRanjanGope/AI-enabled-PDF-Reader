import re
from typing import List, Dict, Any, Optional

class ExtractedEquation:
    def __init__(self, raw_expression: str, latex: str, equation_type: str, bbox: Optional[List[float]] = None):
        self.raw_expression = raw_expression
        self.latex = latex
        self.equation_type = equation_type  # inline, display, formula
        self.bbox = bbox

    def to_dict(self) -> Dict[str, Any]:
        return {
            "raw_expression": self.raw_expression,
            "latex": self.latex,
            "equation_type": self.equation_type,
            "bbox": self.bbox
        }

class EquationExtractor:
    # Common math symbols and patterns
    MATH_INDICATORS = [
        r"\\frac", r"\\int", r"\\sum", r"\\lim", r"\\sqrt", r"\\cdot", r"\\times",
        r"\b(sin|cos|tan|log|ln|exp)\b", r"[\^_\{\}\\]",
        r"(=|<|>|\\le|\\ge|\\approx|\\neq|\\pm)",
        r"(E_1|E_2|V_1|V_2|I_1|I_2|N_1|N_2|Phi_max|\bomega\b|\bpi\b|\btheta\b|\bdelta\b|\blambda\b)"
    ]

    @staticmethod
    def is_math_line(line: str) -> bool:
        """Determines if a given text line represents a mathematical formula or equation."""
        line = line.strip()
        if not line:
            return False
        
        # Check explicit math delimiters
        if ("$" in line) or ("\\(" in line) or ("\\[" in line):
            return True

        # Check for equals sign with numerical or symbol operands
        if "=" in line and len(line) < 120:
            # Check if has operators or numbers
            if re.search(r"[\d\+\-\*\/\^]", line):
                return True

        # Check math keywords
        for pattern in EquationExtractor.MATH_INDICATORS:
            if re.search(pattern, line):
                return True

        return False

    @staticmethod
    def normalize_to_latex(expression: str) -> str:
        r"""
        Converts standard plain-text math notation into clean LaTeX syntax.
        Example: 'E1 = 4.44 * f * N1 * Phi_max' -> 'E_1 = 4.44 \cdot f \cdot N_1 \cdot \Phi_{max}'
        """
        expr = expression.strip()
        
        # Strip existing $ or $$
        expr = re.sub(r"^\$\$|\$\$$|^\$|\$$", "", expr).strip()

        # Replace multiplication * with \cdot
        expr = re.sub(r"\s*\*\s*", r" \\cdot ", expr)

        # Replace common engineering subscripts: E1 -> E_1, V2 -> V_2, N1 -> N_1, I2 -> I_2
        expr = re.sub(r"\b([A-Za-z])(\d+)\b", r"\1_\2", expr)

        # Replace Greek words with LaTeX Greek
        greek_replacements = {
            r"\bPhi_max\b": r"\\Phi_{max}",
            r"\bphi\b": r"\\phi",
            r"\bPhi\b": r"\\Phi",
            r"\bomega\b": r"\\omega",
            r"\bpi\b": r"\\pi",
            r"\btheta\b": r"\\theta",
            r"\blambda\b": r"\\lambda",
            r"\bdelta\b": r"\\delta",
            r"\balpha\b": r"\\alpha",
            r"\bbeta\b": r"\\beta",
            r"\bgamma\b": r"\\gamma",
            r"\bmu\b": r"\\mu",
            r"\bsigma\b": r"\\sigma",
        }
        for word_pattern, latex_rep in greek_replacements.items():
            expr = re.sub(word_pattern, latex_rep, expr)

        # Division a / b -> \frac{a}{b} when simple
        fraction_match = re.search(r"(\w+)\s*\/\s*(\w+)", expr)
        if fraction_match and not ("\\" in fraction_match.group(0)):
            num, den = fraction_match.group(1), fraction_match.group(2)
            expr = expr.replace(f"{num} / {den}", f"\\frac{{{num}}}{{{den}}}")
            expr = expr.replace(f"{num}/{den}", f"\\frac{{{num}}}{{{den}}}")

        return expr

    @staticmethod
    def extract_equations_from_blocks(blocks: List[Dict[str, Any]]) -> List[ExtractedEquation]:
        results: List[ExtractedEquation] = []
        
        for b in blocks:
            text = b.get("text", "")
            lines = text.split("\n")
            for line in lines:
                if EquationExtractor.is_math_line(line):
                    latex = EquationExtractor.normalize_to_latex(line)
                    eq_type = "display" if len(lines) == 1 else "inline"
                    results.append(ExtractedEquation(
                        raw_expression=line.strip(),
                        latex=latex,
                        equation_type=eq_type,
                        bbox=b.get("bbox")
                    ))
                    
        return results

equation_extractor = EquationExtractor()
