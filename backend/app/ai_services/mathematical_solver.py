import re
import logging
from typing import Dict, Any, Optional, List
import sympy as sp
from sympy.parsing.sympy_parser import (
    parse_expr,
    standard_transformations,
    implicit_multiplication_application,
    convert_xor
)

logger = logging.getLogger(__name__)

TRANSFORMATIONS = standard_transformations + (
    implicit_multiplication_application,
    convert_xor
)

class MathematicalSolver:
    """
    Symbolic mathematics engine powered by SymPy.
    Provides verified analytical solutions, step verification, calculus, and LaTeX generation.
    """

    @staticmethod
    def clean_math_string(expr_str: str) -> str:
        """Sanitizes user/OCR mathematical strings for safe SymPy parsing."""
        expr_str = expr_str.strip()
        # Remove trailing periods, equals, dollar signs
        expr_str = re.sub(r"^[\$]+|[\$]+$", "", expr_str)
        # Convert LaTeX common notations
        expr_str = expr_str.replace(r"\cdot", "*").replace(r"\times", "*")
        expr_str = expr_str.replace("^", "**")
        # Replace common fractions \frac{a}{b} -> (a)/(b)
        expr_str = re.sub(r"\\frac\{([^{}]+)\}\{([^{}]+)\}", r"((\1)/(\2))", expr_str)
        # Remove \left, \right
        expr_str = expr_str.replace(r"\left", "").replace(r"\right", "")
        return expr_str

    @classmethod
    def parse_safe(cls, expr_str: str) -> Optional[sp.Expr]:
        """Safely parses mathematical expression into SymPy expression."""
        cleaned = cls.clean_math_string(expr_str)
        try:
            return parse_expr(cleaned, transformations=TRANSFORMATIONS, evaluate=False)
        except Exception as e:
            logger.debug(f"Failed to parse mathematical expression '{expr_str}': {e}")
            return None

    @classmethod
    def solve_algebraic(cls, equation_str: str, variable_str: str = "x") -> Dict[str, Any]:
        """
        Solves algebraic equation or equality for specified variable.
        e.g. '2*x + 5 = 15' or 'x^2 - 4 = 0'
        """
        try:
            cleaned = cls.clean_math_string(equation_str)
            var = sp.Symbol(variable_str)

            if "=" in cleaned:
                lhs_str, rhs_str = cleaned.split("=", 1)
                lhs = parse_expr(lhs_str, transformations=TRANSFORMATIONS)
                rhs = parse_expr(rhs_str, transformations=TRANSFORMATIONS)
                eq = sp.Eq(lhs, rhs)
                solutions = sp.solve(eq, var)
            else:
                expr = parse_expr(cleaned, transformations=TRANSFORMATIONS)
                eq = sp.Eq(expr, 0)
                solutions = sp.solve(expr, var)

            sol_latex = [sp.latex(s) for s in solutions]
            return {
                "success": True,
                "variable": variable_str,
                "solutions": [str(s) for s in solutions],
                "latex": ", ".join(sol_latex) if sol_latex else "No solution",
                "equation_latex": sp.latex(eq)
            }
        except Exception as e:
            return {
                "success": False,
                "error": str(e)
            }

    @classmethod
    def differentiate(cls, expr_str: str, var_str: str = "x", order: int = 1) -> Dict[str, Any]:
        """Computes symbolic derivative d^n/dx^n."""
        try:
            var = sp.Symbol(var_str)
            expr = parse_expr(cls.clean_math_string(expr_str), transformations=TRANSFORMATIONS)
            deriv = sp.diff(expr, var, order)
            return {
                "success": True,
                "expression": str(expr),
                "derivative": str(deriv),
                "latex": sp.latex(deriv),
                "steps": [
                    {"step": f"Differentiating with respect to {var_str}", "result_latex": sp.latex(deriv)}
                ]
            }
        except Exception as e:
            return {"success": False, "error": str(e)}

    @classmethod
    def integrate_expr(cls, expr_str: str, var_str: str = "x", lower: Optional[str] = None, upper: Optional[str] = None) -> Dict[str, Any]:
        """Computes definite or indefinite symbolic integral."""
        try:
            var = sp.Symbol(var_str)
            expr = parse_expr(cls.clean_math_string(expr_str), transformations=TRANSFORMATIONS)

            if lower is not None and upper is not None:
                low = parse_expr(cls.clean_math_string(str(lower)), transformations=TRANSFORMATIONS)
                up = parse_expr(cls.clean_math_string(str(upper)), transformations=TRANSFORMATIONS)
                integral = sp.integrate(expr, (var, low, up))
                integral_latex = sp.latex(integral)
            else:
                integral = sp.integrate(expr, var)
                integral_latex = f"{sp.latex(integral)} + C"

            return {
                "success": True,
                "expression": str(expr),
                "integral": str(integral),
                "latex": integral_latex
            }
        except Exception as e:
            return {"success": False, "error": str(e)}

    @classmethod
    def evaluate_numerical(cls, expr_str: str, substitutions: Optional[Dict[str, float]] = None) -> Dict[str, Any]:
        """Evaluates an expression with numeric substitutions."""
        try:
            expr = parse_expr(cls.clean_math_string(expr_str), transformations=TRANSFORMATIONS)
            if substitutions:
                sym_subs = {sp.Symbol(k): v for k, v in substitutions.items()}
                eval_expr = expr.subs(sym_subs)
            else:
                eval_expr = expr

            num_val = float(eval_expr.evalf())
            return {
                "success": True,
                "value": num_val,
                "latex": sp.latex(eval_expr),
                "simplified": str(sp.simplify(eval_expr))
            }
        except Exception as e:
            return {"success": False, "error": str(e)}

    @classmethod
    def verify_equality(cls, lhs_str: str, rhs_str: str) -> Dict[str, Any]:
        """
        Symbolically verifies whether LHS == RHS (e.g. verifying derivation steps).
        """
        try:
            lhs = parse_expr(cls.clean_math_string(lhs_str), transformations=TRANSFORMATIONS)
            rhs = parse_expr(cls.clean_math_string(rhs_str), transformations=TRANSFORMATIONS)
            diff = sp.simplify(lhs - rhs)
            is_equal = (diff == 0)
            return {
                "verified": bool(is_equal),
                "simplified_difference": str(diff),
                "lhs_latex": sp.latex(lhs),
                "rhs_latex": sp.latex(rhs)
            }
        except Exception as e:
            return {
                "verified": False,
                "error": str(e)
            }

    @classmethod
    def attempt_auto_verification(cls, question_text: str) -> Optional[Dict[str, Any]]:
        """
        Attempts to find algebraic, calculus, or physics expressions within a question
        and verify/solve them symbolically.
        """
        # Look for explicit equations like '... where x^2 - 4x + 3 = 0' or 'calculate 50 / 10'
        eq_match = re.search(r"([0-9a-zA-Z\s\+\-\*\/\^\(\)]+\s*=\s*[0-9a-zA-Z\s\+\-\*\/\^\(\)]+)", question_text)
        if eq_match:
            candidate = eq_match.group(1).strip()
            # Avoid single character comparisons
            if len(candidate) > 3 and any(c.isdigit() for c in candidate):
                res = cls.solve_algebraic(candidate)
                if res.get("success") and res.get("solutions"):
                    return {
                        "verified": True,
                        "method": "SymPy algebraic solver",
                        "target_equation": candidate,
                        "solutions": res["solutions"],
                        "latex": res["latex"]
                    }

        # Look for numerical expressions like "50 V / 10 ohm" or "20 * 5"
        calc_match = re.search(r"(\d+(?:\.\d+)?)\s*([\+\-\*\/])\s*(\d+(?:\.\d+)?)", question_text)
        if calc_match:
            try:
                op_str = f"{calc_match.group(1)} {calc_match.group(2)} {calc_match.group(3)}"
                val_res = cls.evaluate_numerical(op_str)
                if val_res.get("success"):
                    return {
                        "verified": True,
                        "method": "SymPy numerical evaluation",
                        "operation": op_str,
                        "computed_value": val_res["value"],
                        "latex": val_res["latex"]
                    }
            except Exception:
                pass

        return None
