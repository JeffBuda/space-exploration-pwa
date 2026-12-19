#!/usr/bin/env python3
"""Writes the committed CPython 3.12 digests for PyBot's `random` (S2-5, PB-049).

Run from the repository root with Python 3.12 (no npm script: knip would flag the python binary):

    python scripts/pybot/random_oracle.py

For every seed in SEEDS, each `random` call is drawn from a fresh `random.Random(seed)`, exactly as CPython seeds it,
and the results are written as one text line per draw (floats as their IEEE bits, so no text formatting is involved).
Each (seed, call) pair stores the SHA-256 of its lines in tests/pybot/golden/random.json. The PyBot Vitest charter
(src/pybot/vm/random/randomOracle.test.ts) recomputes the same digests from its own MT19937 and must match every one.
The digests are the oracle: a changed digest is a change in the generator, not a new expectation to write down.
"""

import hashlib
import json
import random
import struct
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
GOLDEN_PATH = ROOT / "tests" / "pybot" / "golden" / "random.json"
DRAWS = 1000
CHOICES = [11, 22, 33, 44, 55, 66, 77]
SEEDS = list(range(100)) + [(index + 1) * 2**46 + index for index in range(100)]


def float_line(value: float) -> str:
    return "f" + struct.pack(">d", value).hex()


def int_line(value: int) -> str:
    return f"i{value}"


def list_line(values: list[int]) -> str:
    return "l" + ",".join(str(value) for value in values)


def digest(lines: list[str]) -> str:
    return hashlib.sha256(("\n".join(lines) + "\n").encode("utf-8")).hexdigest()


def draws(count: int, make) -> list[str]:
    return [make() for _ in range(count)]


def call_lines(seed: int, call: str) -> list[str]:
    rng = random.Random(seed)
    if call == "random":
        return draws(DRAWS, lambda: float_line(rng.random()))
    if call == "uniform":
        return draws(DRAWS, lambda: float_line(rng.uniform(-3, 10.25)))
    if call == "randint":
        return draws(DRAWS, lambda: int_line(rng.randint(-5, 9)))
    if call == "randrange":
        return draws(DRAWS, lambda: int_line(rng.randrange(3, 1000, 7)))
    if call == "choice":
        return draws(DRAWS, lambda: int_line(rng.choice(CHOICES)))
    if call == "shuffle":
        return [list_line(shuffled(rng, size)) for size in range(51)]
    if call == "sample":
        return [list_line(rng.sample(list(range(size)), k)) for size in range(51) for k in range(size + 1)]
    if call == "sampleLarge":
        return [list_line(rng.sample(list(range(size)), k)) for size in (100, 300) for k in range(51)]
    raise ValueError(call)


def shuffled(rng: random.Random, size: int) -> list[int]:
    items = list(range(size))
    rng.shuffle(items)
    return items


CALLS = ["random", "uniform", "randint", "randrange", "choice", "shuffle", "sample", "sampleLarge"]


def main() -> int:
    if sys.version_info[:2] != (3, 12):
        print(f"pybot:random-oracle: needs CPython 3.12, found {sys.version.split()[0]}", file=sys.stderr)
        return 2
    groups = {
        call: {
            "lines": len(call_lines(SEEDS[0], call)),
            "sha256": [digest(call_lines(seed, call)) for seed in SEEDS],
        }
        for call in CALLS
    }
    document = {
        "python": ".".join(str(part) for part in sys.version_info[:3]),
        "seeds": SEEDS,
        "groups": groups,
    }
    text = json.dumps(document, indent=2, sort_keys=True) + "\n"
    GOLDEN_PATH.write_text(text, encoding="utf-8")
    print(f"pybot:random-oracle: wrote {len(SEEDS)} seeds x {len(CALLS)} calls to {GOLDEN_PATH.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
