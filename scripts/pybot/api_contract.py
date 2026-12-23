#!/usr/bin/env python3
"""PyBot API contract check: the typed stubs, their docstrings and the command registry must agree.

Each rule is named by its code where it is checked: R1 to R5 read the stubs with `ast`; H1 and H2 keep the
stubs inert. Nothing is executed and no game code is imported. Usage:
`python3 scripts/pybot/api_contract.py [--stubs DIR] [--fixture-manifest]`. It prints `path:line rule message`
for each failure and exits 1 when there is any.
"""

from __future__ import annotations

import argparse
import ast
import json
import re
import sys
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_STUBS = ROOT / "pybot-stubs" / "pybot"
DEFAULT_MANIFEST = ROOT / "pybot-stubs" / "manifest.json"
FIXTURE_MANIFEST = ROOT / "tests" / "pybot" / "contract" / "manifest.json"

CALLABLE_MODULES = frozenset({"commands", "queries", "helpers", "debug", "log", "recon"})
COMMAND_MODULE = "v1/commands"
PAYLOAD_NAMES = frozenset({"cost", "price", "bid", "ask", "payload", "table"})
UNIT_WORDS = re.compile(r"\b(seconds|energy|credits|count|units|percent|ratio)\b")
ALLOWED_IMPORT_ROOTS = frozenset({"__future__", "dataclasses", "enum", "typing", "collections", "pybot"})
SECTION_TITLES = frozenset({"Args", "Returns", "Example", "Invariants", "Attributes"})
ENTRY = re.compile(r"^\*{0,2}(\w+)(?:\s*\([^)]*\))?\s*:(.*)$")


@dataclass(frozen=True)
class Problem:
    path: Path
    line: int
    rule: str
    message: str

    def render(self) -> str:
        return f"{self.path}:{self.line} {self.rule} {self.message}"


def inside_repo(path: Path) -> bool:
    """True when the path, with symlinks and `..` resolved, stays under the repository root."""
    return path.resolve().is_relative_to(ROOT)


def repo_path(value: str) -> Path:
    path = Path(value)
    if not inside_repo(path):
        raise argparse.ArgumentTypeError(f"{value} is outside the repository")
    return path


def indent_of(line: str) -> int:
    return len(line) - len(line.lstrip())


def section_body(doc: str, title: str) -> list[str] | None:
    lines = doc.splitlines()
    start = next((i for i, line in enumerate(lines) if line.strip() == f"{title}:"), None)
    if start is None:
        return None
    indent = indent_of(lines[start])
    body: list[str] = []
    for line in lines[start + 1 :]:
        if line.strip() and indent_of(line) <= indent:
            break
        body.append(line)
    return body


def entries(body: list[str] | None) -> dict[str, str]:
    """Maps each `name: text` entry of a section to its text, with the lines under it."""
    texts: dict[str, list[str]] = {}
    lines = [line for line in body or [] if line.strip()]
    base = min((indent_of(line) for line in lines), default=0)
    current: str | None = None
    for line in lines:
        match = ENTRY.match(line.strip()) if indent_of(line) == base else None
        if match:
            current = match.group(1)
            texts[current] = [match.group(2).strip()]
        elif current is not None:
            texts[current].append(line.strip())
    return {name: " ".join(parts) for name, parts in texts.items()}


def docstring(node: ast.AST) -> str:
    return ast.get_docstring(node) or ""


def is_docstring(statement: ast.stmt) -> bool:
    return (
        isinstance(statement, ast.Expr)
        and isinstance(statement.value, ast.Constant)
        and isinstance(statement.value.value, str)
    )


def is_ellipsis(statement: ast.stmt) -> bool:
    return (
        isinstance(statement, ast.Expr)
        and isinstance(statement.value, ast.Constant)
        and statement.value.value is Ellipsis
    )


def call_name(func: ast.expr) -> str:
    if isinstance(func, ast.Name):
        return func.id
    return func.attr if isinstance(func, ast.Attribute) else ""


def is_frozen_record(cls: ast.ClassDef) -> bool:
    for decorator in cls.decorator_list:
        if isinstance(decorator, ast.Call) and call_name(decorator.func) == "dataclass":
            if any(
                keyword.arg == "frozen"
                and isinstance(keyword.value, ast.Constant)
                and keyword.value.value is True
                for keyword in decorator.keywords
            ):
                return True
    return False


def public_nodes(tree: ast.Module) -> list[ast.FunctionDef | ast.ClassDef]:
    return [
        node
        for node in tree.body
        if isinstance(node, (ast.FunctionDef, ast.ClassDef)) and not node.name.startswith("_")
    ]


def public_methods(cls: ast.ClassDef) -> list[ast.FunctionDef]:
    return [
        node
        for node in cls.body
        if isinstance(node, ast.FunctionDef) and not node.name.startswith("_")
    ]


def parameter_names(fn: ast.FunctionDef) -> list[str]:
    arguments = [*fn.args.posonlyargs, *fn.args.args, *fn.args.kwonlyargs]
    names = [argument.arg for argument in arguments]
    names += [argument.arg for argument in (fn.args.vararg, fn.args.kwarg) if argument]
    return [name for name in names if name not in ("self", "cls")]


def summary_problems(path: Path, node: ast.AST, name: str) -> list[Problem]:
    lines = docstring(node).strip().splitlines()
    first = lines[0].strip() if lines else ""
    if not first or first.rstrip(":") in SECTION_TITLES:
        return [Problem(path, getattr(node, "lineno", 0), "R1", f"{name} has no summary line")]
    return []


def function_problems(path: Path, fn: ast.FunctionDef, example_required: bool) -> list[Problem]:
    doc = docstring(fn)
    documented = entries(section_body(doc, "Args"))
    problems: list[Problem] = []
    for name in parameter_names(fn):
        if name not in documented:
            message = f"{fn.name}: Args has no entry for `{name}`"
            problems.append(Problem(path, fn.lineno, "R2", message))
        if name in PAYLOAD_NAMES:
            message = f"{fn.name}: parameter `{name}` is on the payload list (PB-011)"
            problems.append(Problem(path, fn.lineno, "R3", message))
    if section_body(doc, "Returns") is None:
        problems.append(Problem(path, fn.lineno, "R2", f"{fn.name} has no Returns: section"))
    if example_required and section_body(doc, "Example") is None:
        problems.append(Problem(path, fn.lineno, "R1", f"{fn.name} has no Example: block"))
    return problems


def record_problems(path: Path, cls: ast.ClassDef) -> list[Problem]:
    doc = docstring(cls)
    problems: list[Problem] = []
    if section_body(doc, "Invariants") is None:
        message = f"record {cls.name} has no Invariants: section"
        problems.append(Problem(path, cls.lineno, "R2", message))
    attributes = entries(section_body(doc, "Attributes"))
    for statement in cls.body:
        if not (isinstance(statement, ast.AnnAssign) and isinstance(statement.target, ast.Name)):
            continue
        field = statement.target.id
        text = attributes.get(field)
        if text is None:
            message = f"record {cls.name}: field {field} has no Attributes: entry"
            problems.append(Problem(path, statement.lineno, "R2", message))
        elif "Visibility:" not in text and not UNIT_WORDS.search(text.lower()):
            message = f"record {cls.name}: field {field} names no unit and no Visibility:"
            problems.append(Problem(path, statement.lineno, "R2", message))
    return problems


def class_problems(path: Path, cls: ast.ClassDef) -> list[Problem]:
    problems = record_problems(path, cls) if is_frozen_record(cls) else []
    for method in public_methods(cls):
        problems += summary_problems(path, method, method.name)
        problems += function_problems(path, method, example_required=False)
    return problems


def module_problems(path: Path, tree: ast.Module) -> list[Problem]:
    example_required = path.stem in CALLABLE_MODULES
    problems: list[Problem] = []
    for node in public_nodes(tree):
        problems += summary_problems(path, node, node.name)
        if isinstance(node, ast.ClassDef):
            problems += class_problems(path, node)
        else:
            problems += function_problems(path, node, example_required)
    return problems


def import_roots(node: ast.Import | ast.ImportFrom) -> list[str]:
    if isinstance(node, ast.Import):
        return [alias.name.split(".")[0] for alias in node.names]
    return [(node.module or "").split(".")[0]]


def statement_problem(path: Path, index: int, node: ast.stmt) -> list[Problem]:
    if isinstance(node, (ast.Import, ast.ImportFrom)):
        return [
            Problem(path, node.lineno, "H1", f"imports {root or 'a relative module'}; stubs may not")
            for root in import_roots(node)
            if root not in ALLOWED_IMPORT_ROOTS
        ]
    if isinstance(node, ast.AnnAssign):
        value = node.value
        if value is None or (isinstance(value, ast.Constant) and value.value is Ellipsis):
            return []
        return [Problem(path, node.lineno, "H1", "assigns a value; stubs only declare")]
    if isinstance(node, (ast.ClassDef, ast.FunctionDef, ast.TypeAlias)) or (
        index == 0 and is_docstring(node)
    ):
        return []
    return [Problem(path, node.lineno, "H1", "runs code at module level")]


def run_problems(path: Path, tree: ast.Module) -> list[Problem]:
    """H1: a stub only declares names (classes, functions, PEP 695 `type` aliases).

    It imports the standard typing modules and nothing else.
    """
    return [
        problem
        for index, node in enumerate(tree.body)
        for problem in statement_problem(path, index, node)
    ]


def body_problems(path: Path, tree: ast.Module) -> list[Problem]:
    """H2: every function body is `...`, after an optional docstring."""
    problems: list[Problem] = []
    for node in ast.walk(tree):
        if not isinstance(node, ast.FunctionDef):
            continue
        statements = node.body[1:] if is_docstring(node.body[0]) else node.body
        if len(statements) != 1 or not is_ellipsis(statements[0]):
            message = f"{node.name} has a body that is not `...`"
            problems.append(Problem(path, node.lineno, "H2", message))
    return problems


def probes_problems(path: Path, tree: ast.Module) -> list[Problem]:
    """R5: probes are absent until S9-2 (OQ-28)."""
    problems: list[Problem] = []
    if path.stem == "probes":
        problems.append(Problem(path, 0, "R5", "a probes module appears before S9-2 (OQ-28)"))
    scopes = [tree.body] + [node.body for node in tree.body if isinstance(node, ast.ClassDef)]
    for scope in scopes:
        for node in scope:
            name = getattr(node, "name", None)
            if isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name):
                name = node.target.id
            if name == "probes":
                problems.append(Problem(path, node.lineno, "R5", "defines probes before S9-2 (OQ-28)"))
    return problems


def command_stubs(stubs_dir: Path) -> dict[str, int]:
    commands_file = stubs_dir / f"{COMMAND_MODULE}.py"
    if not commands_file.exists():
        return {}
    tree = ast.parse(commands_file.read_text(encoding="utf-8"), filename=str(commands_file))
    return {node.name: node.lineno for node in public_nodes(tree) if isinstance(node, ast.FunctionDef)}


def registry_problems(stubs_dir: Path, manifest_path: Path) -> list[Problem]:
    """R4: the command names in v1/commands.py are the names the registry marks for PyBot."""
    commands_file = stubs_dir / f"{COMMAND_MODULE}.py"
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        registry = {entry["pybot"] for entry in manifest["commands"]}
    except (OSError, ValueError, KeyError, TypeError):
        message = "manifest not found or unreadable; run `npm run pybot:manifest`"
        return [Problem(manifest_path, 0, "R4", message)]
    stubs = command_stubs(stubs_dir)
    missing = [
        Problem(commands_file, line, "R4", f"command {name} has no entry in the registry manifest")
        for name, line in stubs.items()
        if name not in registry
    ]
    orphaned = [
        Problem(manifest_path, 0, "R4", f"registry command {name} has no stub in {COMMAND_MODULE}.py")
        for name in sorted(registry - stubs.keys())
    ]
    return missing + orphaned


def parse_stubs(stubs_dir: Path) -> tuple[list[tuple[Path, ast.Module]], list[Problem]]:
    trees: list[tuple[Path, ast.Module]] = []
    problems: list[Problem] = []
    for path in sorted(stubs_dir.rglob("*.py")):
        try:
            trees.append((path, ast.parse(path.read_text(encoding="utf-8"), filename=str(path))))
        except SyntaxError as error:
            problems.append(Problem(path, error.lineno or 0, "syntax", error.msg))
    return trees, problems


def check(stubs_dir: Path, manifest_path: Path) -> list[Problem]:
    if not inside_repo(stubs_dir):
        return [Problem(stubs_dir, 0, "stubs", "stubs directory is outside the repository")]
    if not stubs_dir.is_dir():
        return [Problem(stubs_dir, 0, "stubs", "stubs directory not found")]
    trees, problems = parse_stubs(stubs_dir)
    for path, tree in trees:
        problems += module_problems(path, tree)
        problems += run_problems(path, tree) + body_problems(path, tree)
        problems += probes_problems(path, tree)
    problems += registry_problems(stubs_dir, manifest_path)
    return sorted(problems, key=lambda problem: (str(problem.path), problem.line, problem.rule))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="PyBot API contract check (rules R1 to R5, H1, H2).")
    parser.add_argument("--stubs", type=repo_path, default=DEFAULT_STUBS)
    parser.add_argument(
        "--fixture-manifest",
        action="store_true",
        help="check against the contract tests' manifest instead of the generated one",
    )
    args = parser.parse_args(argv)
    manifest_path = FIXTURE_MANIFEST if args.fixture_manifest else DEFAULT_MANIFEST
    problems = check(args.stubs, manifest_path)
    for problem in problems:
        print(problem.render())
    if problems:
        print(f"api contract: {len(problems)} problem(s)")
        return 1
    print("api contract: the stubs, their docstrings and the command registry agree (R1 to R5).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
