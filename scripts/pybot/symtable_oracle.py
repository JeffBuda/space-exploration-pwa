#!/usr/bin/env python3
"""Writes the committed CPython 3.12 scope golden for PyBot's Check (S1-2, LANGUAGE.md section 4).

Run from the repository root with Python 3.12:

    python scripts/pybot/symtable_oracle.py
    npx prettier --write tests/pybot/golden/symtable.json

Each program in tests/pybot/corpus/scope_programs.py is compiled by CPython's symtable module. For the
module and for every top-level def, the golden records the names CPython classifies as parameters, locals
and globals. The TypeScript Check computes the same sets, and scope.test.ts compares them. Re-run only when
the corpus changes, and commit the result.
"""

import json
import sys
import symtable
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tests" / "pybot" / "corpus"))

from scope_programs import PROGRAMS  # noqa: E402

OUT = ROOT / "tests" / "pybot" / "golden" / "symtable.json"


def sorted_names(names):
    return sorted(set(names))


def project_function(table):
    symbols = table.get_symbols()
    return {
        "name": table.get_name(),
        "params": sorted_names(s.get_name() for s in symbols if s.is_parameter()),
        "locals": sorted_names(s.get_name() for s in symbols if s.is_local()),
        "globals": sorted_names(s.get_name() for s in symbols if s.is_global()),
    }


def project_module(source, name):
    top = symtable.symtable(source, name, "exec")
    bound = [s.get_name() for s in top.get_symbols() if s.is_assigned() or s.is_imported()]
    functions = [
        project_function(child)
        for child in top.get_children()
        if child.get_type() == "function"
    ]
    return {
        "module": sorted_names(bound),
        "star": "import *" in source,
        "functions": functions,
    }


def main():
    programs = []
    for name, source in PROGRAMS:
        projected = project_module(source, name)
        programs.append({"name": name, "source": source, **projected})
    document = {"python": "3.12", "programs": programs}
    OUT.write_text(json.dumps(document, indent=2, ensure_ascii=True) + "\n", encoding="utf-8")
    print(f"wrote {len(programs)} programs to {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
