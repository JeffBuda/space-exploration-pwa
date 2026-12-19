#!/usr/bin/env python3
"""CPython 3.12 scope projection for PyBot's Check golden (S1-2, LANGUAGE.md section 4).

Each program in tests/pybot/corpus/scope_programs.py is compiled by CPython's symtable module. For the
module and for every top-level def, the golden records the names CPython classifies as parameters, locals
and globals. The TypeScript Check computes the same sets, and scope.test.ts compares them.
scripts/pybot/golden.py writes the committed file from build_document().
"""

import sys
import symtable
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tests" / "pybot" / "corpus"))

from scope_programs import PROGRAMS  # noqa: E402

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


def build_document():
    programs = []
    for name, source in PROGRAMS:
        projected = project_module(source, name)
        programs.append({"name": name, "source": source, **projected})
    return {"python": "3.12", "programs": programs}
