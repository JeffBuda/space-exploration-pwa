#!/usr/bin/env python3
"""Writes the committed CPython 3.12 AST golden for the PyBot parser (S1-1, PB-040).

Run from the repository root with Python 3.12:

    python scripts/pybot/ast_oracle.py
    npx prettier --write tests/pybot/golden/ast.json

Each program (the hand-written corpus in tests/pybot/corpus/ast_programs.py, plus a seeded generated
set) is parsed by CPython's ast.parse, then projected onto a normal form. The TypeScript side
projects PyBot's own AST onto the same form, so the two can be compared with deep equality. The
projection keeps the fields PyBot models and drops positions and everything outside the accepted
subset. Re-run only when the corpus changes, and commit the result.
"""

import ast
import json
import random
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tests" / "pybot" / "corpus"))

from ast_programs import PROGRAMS  # noqa: E402

OUT = ROOT / "tests" / "pybot" / "golden" / "ast.json"
GENERATED_COUNT = 150
GENERATED_SEED = 20261218

FIELDS = {
    "Module": ["body"],
    "Expr": ["value"],
    "Assign": ["targets", "value"],
    "AugAssign": ["target", "op", "value"],
    "If": ["test", "body", "orelse"],
    "While": ["test", "body", "orelse"],
    "For": ["target", "iter", "body", "orelse"],
    "Return": ["value"],
    "Break": [],
    "Continue": [],
    "Pass": [],
    "Name": ["id", "ctx"],
    "BinOp": ["left", "op", "right"],
    "UnaryOp": ["op", "operand"],
    "BoolOp": ["op", "values"],
    "Compare": ["left", "ops", "comparators"],
    "Call": ["func", "args"],
    "Attribute": ["value", "attr", "ctx"],
    "Subscript": ["value", "slice", "ctx"],
    "Tuple": ["elts", "ctx"],
    "List": ["elts", "ctx"],
    "Dict": ["keys", "values"],
    "Import": ["names"],
    "ImportFrom": ["module", "names", "level"],
    "alias": ["name", "asname"],
}


ENUM_TYPES = (ast.operator, ast.unaryop, ast.boolop, ast.cmpop, ast.expr_context)


def project_value(value):
    if isinstance(value, list):
        return [project_value(item) for item in value]
    if isinstance(value, ENUM_TYPES):
        return type(value).__name__
    if isinstance(value, ast.AST):
        return project_node(value)
    return value


def project_constant(node):
    value = node.value
    if value is None:
        return {"kind": "Constant", "type": "None", "value": None}
    if isinstance(value, bool):
        return {"kind": "Constant", "type": "bool", "value": value}
    if isinstance(value, int):
        return {"kind": "Constant", "type": "int", "value": str(value)}
    if isinstance(value, float):
        return {"kind": "Constant", "type": "float", "value": value}
    if isinstance(value, str):
        return {"kind": "Constant", "type": "str", "value": value}
    raise ValueError(f"unexpected constant {value!r}")


def project_function(node):
    if node.args.defaults or node.args.kwonlyargs or node.args.vararg or node.args.kwarg:
        raise ValueError("the accepted subset has positional parameters only")
    return {
        "kind": "FunctionDef",
        "name": node.name,
        "params": [arg.arg for arg in node.args.args],
        "body": project_value(node.body),
        "decorators": project_value(node.decorator_list),
    }


def project_node(node):
    if isinstance(node, ast.Constant):
        return project_constant(node)
    if isinstance(node, ast.FunctionDef):
        return project_function(node)
    name = type(node).__name__
    if name == "Call" and node.keywords:
        raise ValueError("keyword arguments are not in the accepted subset")
    fields = FIELDS.get(name)
    if fields is None:
        raise ValueError(f"{name} is not in the accepted subset")
    projected = {"kind": name}
    for field in fields:
        projected[field] = project_value(getattr(node, field))
    return projected


def project_program(source):
    tree = ast.parse(source, mode="exec", feature_version=(3, 12))
    return project_node(tree)


def generate(count, seed):
    rng = random.Random(seed)
    names = ["a", "b", "x", "y", "ship", "cargo", "_t"]
    literals = ["0", "1", "7", "42", "1_000", "0.5", "2.25", "1e3", "3.", '"s"', "'t'", '"hé"', "True", "False", "None"]
    binops = ["+", "-", "*", "/", "//", "%", "**"]
    compares = ["<", "<=", ">", ">=", "==", "!=", "in", "not in"]

    def expr(depth):
        if depth <= 0 or rng.random() < 0.3:
            return rng.choice(names + literals)
        kind = rng.randrange(8)
        left, right = expr(depth - 1), expr(depth - 1)
        if kind == 0:
            return f"({left} {rng.choice(binops)} {right})"
        if kind == 1:
            return f"(-{left})" if rng.random() < 0.5 else f"(not {left})"
        if kind == 2:
            return f"({left} {rng.choice(compares)} {right} {rng.choice(compares)} {expr(depth - 1)})"
        if kind == 3:
            return f"({left} and {right} or {expr(depth - 1)})"
        if kind == 4:
            return f"{rng.choice(names)}({left}, {right})"
        if kind == 5:
            return f"{rng.choice(names)}.{rng.choice(names)}"
        if kind == 6:
            return f"{rng.choice(names)}[{left}]"
        return f"(({left}, {right}), [{right}], {{{left}: {right}}})"

    def target():
        if rng.random() < 0.2:
            return f"{rng.choice(names)}, {rng.choice(names)}"
        if rng.random() < 0.2:
            return f"{rng.choice(names)}[{rng.choice(names)}]"
        return rng.choice(names)

    def block(depth, indent, in_def):
        lines = []
        for _ in range(rng.randrange(1, 4)):
            lines.extend(statement(depth, indent, in_def))
        return lines

    def statement(depth, indent, in_def):
        pad = "    " * indent
        kind = rng.randrange(10 if depth > 0 else 6)
        if kind == 0:
            return [f"{pad}{target()} = {expr(2)}"]
        if kind == 1:
            return [f"{pad}{rng.choice(names)} {rng.choice(binops)}= {expr(2)}"]
        if kind == 2:
            return [f"{pad}{expr(2)}"]
        if kind == 3:
            return [f"{pad}import math", f"{pad}from pybot import trade_step"]
        if kind == 4 and in_def:
            return [f"{pad}return {expr(2)}"]
        if kind == 4:
            return [f"{pad}pass"]
        if kind == 5:
            return [f"{pad}{rng.choice(names)} = {expr(1)}"]
        if kind == 6:
            lines = [f"{pad}if {expr(2)}:"] + block(depth - 1, indent + 1, in_def)
            if rng.random() < 0.5:
                lines += [f"{pad}elif {expr(1)}:"] + block(depth - 1, indent + 1, in_def)
            if rng.random() < 0.5:
                lines += [f"{pad}else:"] + block(depth - 1, indent + 1, in_def)
            return lines
        if kind == 7:
            return [f"{pad}while {expr(2)}:"] + block(depth - 1, indent + 1, in_def)
        if kind == 8:
            return [f"{pad}for {rng.choice(names)} in {expr(2)}:"] + block(depth - 1, indent + 1, in_def)
        params = ", ".join(rng.sample(names, rng.randrange(0, 3)))
        return [f"{pad}def {rng.choice(names)}({params}):"] + block(depth - 1, indent + 1, True)

    programs = []
    for index in range(count):
        lines = block(3, 0, False)
        programs.append((f"generated_{index:03d}", "\n".join(lines) + "\n"))
    return programs


def build_entries():
    hand = [(name, source, "hand") for name, source in PROGRAMS]
    generated = [(name, source, "generated") for name, source in generate(GENERATED_COUNT, GENERATED_SEED)]
    return [
        {"name": name, "origin": origin, "source": source, "ast": project_program(source)}
        for name, source, origin in hand + generated
    ]


def main():
    if sys.version_info[:2] != (3, 12):
        raise SystemExit("ast_oracle.py must run on CPython 3.12")
    document = {"python": "3.12", "programs": build_entries()}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(document, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {len(document['programs'])} programs to {OUT}")


if __name__ == "__main__":
    main()
