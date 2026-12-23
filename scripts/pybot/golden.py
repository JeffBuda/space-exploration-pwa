#!/usr/bin/env python3
"""Writes the committed CPython 3.12 golden for PyBot's run semantics (S1-4, PB-148).

Run from the repository root with Python 3.12, through `npm run pybot:golden`:

    python3 scripts/pybot/golden.py

Every program in tests/pybot/corpus/run/ is executed by CPython and its outcome is written to
tests/pybot/golden/run.json: the value main() returns (encoded with a type tag), the printed text, and
either no error or the exception type and line. The corpus is append-only (TESTING.md, rule 5):
a new program is appended to tests/pybot/golden/run.manifest.json, a changed program is refused, and a
removed program needs a reason in the manifest's "removed" list. scripts/pybot/golden.mjs --check checks
the same rules and the committed golden without Python, and scripts/pybot/golden.test.mjs runs that check.
"""

import hashlib
import io
import json
import random
import re
import sys
import traceback
from contextlib import redirect_stdout
from pathlib import Path
from types import ModuleType

ROOT = Path(__file__).resolve().parents[2]
CORPUS_DIR = ROOT / "tests" / "pybot" / "corpus" / "run"
GOLDEN_PATH = ROOT / "tests" / "pybot" / "golden" / "run.json"
MANIFEST_PATH = ROOT / "tests" / "pybot" / "golden" / "run.manifest.json"
PROGRAM_FILENAME = "<pybot>"
PRELUDE_PATH = ROOT / "src" / "pybot" / "prelude" / "helpers.py"
NAME_PATTERN = re.compile(r"^[a-z][a-z0-9_]*$")
# The host seed of every run (S2-5, PB-049): scripts cannot seed, so the runner seeds CPython before each program,
# and the VM test seeds its generator with the same value, recorded in the golden as "randomSeed".
GOLDEN_RANDOM_SEED = 1


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def corpus_digest(cases: list[dict[str, str]]) -> str:
    text = "".join(f"{case['name']}\x1f{case['sha256']}\x1e" for case in cases)
    return sha256_hex(text.encode("utf-8"))


def read_corpus() -> list[dict[str, str]]:
    cases = []
    for path in sorted(CORPUS_DIR.glob("*.py"), key=lambda item: item.stem):
        # Git may check files out with CRLF on Windows (eol=crlf); digest LF text so the golden is stable.
        data = path.read_bytes().replace(b"\r\n", b"\n")
        cases.append({"name": path.stem, "sha256": sha256_hex(data), "source": data.decode("utf-8")})
    return cases


def read_manifest() -> dict[str, list[dict[str, str]]]:
    if not MANIFEST_PATH.exists():
        return {"cases": [], "removed": []}
    return json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))


def append_new_cases(cases: list[dict[str, str]], manifest: dict[str, list[dict[str, str]]]) -> None:
    listed = {entry["name"] for entry in manifest["cases"]}
    for case in cases:
        if case["name"] not in listed:
            manifest["cases"].append({"name": case["name"], "sha256": case["sha256"]})


def manifest_problems(cases: list[dict[str, str]], manifest: dict[str, list[dict[str, str]]]) -> list[str]:
    current = {case["name"]: case["sha256"] for case in cases}
    removed = {entry["name"]: entry.get("reason", "") for entry in manifest["removed"]}
    problems = [f"{name}: the name must match [a-z][a-z0-9_]*" for name in current if not NAME_PATTERN.match(name)]
    listed = {entry["name"] for entry in manifest["cases"]}
    for entry in manifest["cases"]:
        name = entry["name"]
        if name in current:
            if current[name] != entry["sha256"]:
                problems.append(f"{name}: changed after it was committed; add a new case instead")
        elif not removed.get(name, "").strip():
            problems.append(f"{name}: missing from the corpus, with no reason in \"removed\"")
    for name in current:
        if name not in listed:
            problems.append(f"{name}: not in the manifest")
    for name in removed:
        if name in current:
            problems.append(f"{name}: listed as removed but still in the corpus")
    return problems


def encode(value: object) -> dict[str, object]:
    if value is None:
        return {"type": "None"}
    if isinstance(value, bool):
        return {"type": "bool", "value": value}
    if isinstance(value, int):
        return {"type": "int", "value": str(value)}
    if isinstance(value, float):
        return {"type": "float", "value": repr(value)}
    if isinstance(value, str):
        return {"type": "str", "value": value}
    if isinstance(value, list):
        return {"type": "list", "items": [encode(item) for item in value]}
    if isinstance(value, tuple):
        return {"type": "tuple", "items": [encode(item) for item in value]}
    if isinstance(value, dict):
        return {"type": "dict", "items": [[encode(key), encode(item)] for key, item in value.items()]}
    raise TypeError(f"the golden cannot encode {type(value).__name__}")


def error_line(error: BaseException) -> int | None:
    if isinstance(error, SyntaxError):
        return error.lineno
    lines = [
        lineno
        for frame, lineno in traceback.walk_tb(error.__traceback__)
        if frame.f_code.co_filename == PROGRAM_FILENAME
    ]
    return lines[-1] if lines else None


def run_case(source: str) -> dict[str, object]:
    namespace: dict[str, object] = {"__name__": "__pybot__"}
    printed = io.StringIO()
    random.seed(GOLDEN_RANDOM_SEED)
    try:
        code = compile(source, PROGRAM_FILENAME, "exec")
        with redirect_stdout(printed):
            exec(code, namespace)
            entry = namespace.get("main")
            value = entry() if callable(entry) else None
        return {"status": "returned", "value": encode(value), "printed": printed.getvalue(), "error": None}
    except Exception as error:
        return {
            "status": "raised",
            "value": None,
            "printed": printed.getvalue(),
            "error": {"type": type(error).__name__, "line": error_line(error)},
        }


def golden_document(cases: list[dict[str, str]]) -> dict[str, object]:
    return {
        "python": ".".join(str(part) for part in sys.version_info[:3]),
        "randomSeed": GOLDEN_RANDOM_SEED,
        "corpusSha256": corpus_digest(cases),
        "cases": [
            {"name": case["name"], "sha256": case["sha256"], "outcome": run_case(case["source"])}
            for case in cases
        ],
    }


def write_json(path: Path, document: object) -> None:
    text = json.dumps(document, indent=2, ensure_ascii=False, sort_keys=True) + "\n"
    path.write_text(text, encoding="utf-8")


def install_pybot_module() -> None:
    """The pybot package, with the helper library's own source run under CPython as `pybot.v1` (PB-144). Its native
    queries and verbs need the game, so a golden program calls only the helpers that need none, such as sort_by,
    max_by and min_by."""
    package = ModuleType("pybot")
    package.__path__ = []
    v1 = ModuleType("pybot.v1")
    source = PRELUDE_PATH.read_text(encoding="utf-8")
    exec(compile(source, "<pybot helpers>", "exec"), v1.__dict__)
    package.v1 = v1
    sys.modules["pybot"] = package
    sys.modules["pybot.v1"] = v1


def main() -> int:
    if sys.version_info[:2] != (3, 12):
        print(f"pybot:golden: needs CPython 3.12, found {sys.version.split()[0]}", file=sys.stderr)
        return 2
    install_pybot_module()
    cases = read_corpus()
    manifest = read_manifest()
    append_new_cases(cases, manifest)
    problems = manifest_problems(cases, manifest)
    if problems:
        for problem in problems:
            print(f"pybot:golden: {problem}", file=sys.stderr)
        return 1
    write_json(MANIFEST_PATH, manifest)
    write_json(GOLDEN_PATH, golden_document(cases))
    print(f"pybot:golden: wrote {len(cases)} cases to {GOLDEN_PATH.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
