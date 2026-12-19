#!/usr/bin/env python3
"""Writes the CPython 3.12 expected output that PyBot's tests read (S1-4, PB-148).

Run it through `npm run pybot:golden`, which formats the files and records the generation in the
append-only manifest. Writes tests/pybot/golden/ast.json and symtable.json and needs CPython 3.12.
"""

import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
GOLDEN_DIR = ROOT / "tests" / "pybot" / "golden"

sys.path.insert(0, str(HERE))

import ast_oracle  # noqa: E402
import symtable_oracle  # noqa: E402

OUTPUTS = (
    ("ast.json", ast_oracle.build_document, False),
    ("symtable.json", symtable_oracle.build_document, True),
)


def main():
    if sys.version_info[:2] != (3, 12):
        raise SystemExit("golden.py must run on CPython 3.12")
    for name, build, ascii_only in OUTPUTS:
        document = build()
        path = GOLDEN_DIR / name
        path.write_text(json.dumps(document, ensure_ascii=ascii_only, indent=2) + "\n", encoding="utf-8")
        print(f"wrote {path.relative_to(ROOT).as_posix()} ({len(document['programs'])} programs)")


if __name__ == "__main__":
    main()
