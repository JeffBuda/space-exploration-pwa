#!/usr/bin/env python3
"""CPython 3.12 side of the differential fuzzer (S2-7). Reads a JSON list of PyBot program sources on stdin and writes
a JSON list of outcomes in the golden's shape, one per source, in order. Each outcome comes from golden.run_case, the
same function that writes tests/pybot/golden/run.json, so the fuzzer and the committed golden agree by construction.
A program that runs past the time limit gets the status "timeout": minimisation can delete the line that ends a loop.
"""

import json
import os
import signal
import sys
import warnings

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))

import golden

SECONDS_PER_PROGRAM = 0.25


class Timeout(BaseException):
    """Raised by the alarm. A BaseException, so golden.run_case (which catches Exception) cannot swallow it."""


def on_alarm(signum, frame):
    raise Timeout()


def run_with_limit(source: str) -> dict:
    signal.setitimer(signal.ITIMER_REAL, SECONDS_PER_PROGRAM)
    try:
        return golden.run_case(source)
    except Timeout:
        return {"status": "timeout", "value": None, "printed": "", "error": None}
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)


def main() -> int:
    if sys.version_info[:2] != (3, 12):
        print(f"pybot:fuzz:diff: needs CPython 3.12, found {sys.version.split()[0]}", file=sys.stderr)
        return 2
    warnings.simplefilter("ignore")
    signal.signal(signal.SIGALRM, on_alarm)
    sources = json.load(sys.stdin)
    json.dump([run_with_limit(source) for source in sources], sys.stdout)
    return 0


if __name__ == "__main__":
    sys.exit(main())
