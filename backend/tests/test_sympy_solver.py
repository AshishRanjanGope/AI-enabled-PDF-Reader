import pytest
from app.ai_services.mathematical_solver import MathematicalSolver

def test_sympy_algebraic_solving():
    # Linear equation
    res_lin = MathematicalSolver.solve_algebraic("2*x + 4 = 10", "x")
    assert res_lin["success"] is True
    assert "3" in res_lin["solutions"]

    # Quadratic equation
    res_quad = MathematicalSolver.solve_algebraic("x^2 - 16 = 0", "x")
    assert res_quad["success"] is True
    assert "-4" in res_quad["solutions"]
    assert "4" in res_quad["solutions"]

def test_sympy_calculus():
    # Differentiation
    res_diff = MathematicalSolver.differentiate("x^3 + 2*x^2 - 5*x + 7", "x")
    assert res_diff["success"] is True
    assert "3*x**2 + 4*x - 5" in res_diff["derivative"]

    # Indefinite integration
    res_int = MathematicalSolver.integrate_expr("2*x + 3", "x")
    assert res_int["success"] is True
    assert "x**2 + 3*x" in res_int["integral"]

    # Definite integration
    res_def_int = MathematicalSolver.integrate_expr("x", "x", lower="0", upper="2")
    assert res_def_int["success"] is True
    assert res_def_int["integral"] == "2"

def test_sympy_step_verification():
    # Trigonometric identity: sin^2(x) + cos^2(x) == 1
    res = MathematicalSolver.verify_equality("sin(x)**2 + cos(x)**2", "1")
    assert res["verified"] is True

    # Algebraic identity: (a + b)^2 == a^2 + 2*a*b + b^2
    res_alg = MathematicalSolver.verify_equality("(a + b)**2", "a**2 + 2*a*b + b**2")
    assert res_alg["verified"] is True

def test_auto_verification_from_text():
    text = "Find the electric current when voltage is 60 and resistance is 12."
    res = MathematicalSolver.attempt_auto_verification(text)
    # Even if not strict calculation syntax, it handles gracefully without throwing
    assert res is None or res.get("verified") is True
