# PyBot Documentation

Welcome to the player programming guide and typed API reference for **PyBot** in **Space Exploration PWA**.

PyBot lets you write deterministic **Python 3.12** scripts to automate both:

- **AutoPylot** — your ship's onboard automation script (navigating, scanning, mining, trading, running contracts, and launching probes; active minigames are resolved automatically by the host via the d100 roll).
- **Recon Probes** — autonomous unmanned probes (`ProbeTier.RECON_MK1`, `ProbeTier.RECON_MK2`, `ProbeTier.RECON_MK3`) that scout frontier systems, scan celestial bodies, and catalog Periodic Table elements while obeying strict fog of war.

You can write, test, and step through scripts on desktop in **[PyBot IDE](/space-exploration-pwa/pybot-ide/)** or run them directly inside the mobile game under **Comms → PyBot** (with CodeMirror Python syntax highlighting) and through **StarBot** chat commands.

## Quick Start: Your First AutoPylot Script

Every PyBot script uses **explicit imports** (no wildcard `import *` and no ambient game globals) and defines a zero-argument `main()` function that returns either a **command** or `None`.

```python
from pybot.v1 import Verb, legal, scan_system, ship, system


def main():
    if not system.scanned and Verb.SCAN_SYSTEM in legal:
        return scan_system()
    print("At " + ship.location + " with " + str(ship.credits) + " credits")
    return None
```

What happens when this script runs:

1. PyBot runs the top-level imports once and calls `main()`.
2. If the current system has not been scanned yet and `Verb.SCAN_SYSTEM` is in `legal`, `main()` returns the `scan_system()` command value. To check a command before returning it, call `is_legal_action(scan_system())`, which answers whether the host would accept it now.
3. The host validates the command against the PlayKit intent ledger and applies it to the game engine.
4. During `Phase.MINIGAME`, the host skips invoking `main()` and automatically resolves the minigame using the seeded d100 roll.
5. Otherwise `main()` prints a status line to the PyBot console and returns `None` (idle until the next state change or 10-second heartbeat).

## AutoPylot vs. Recon Probes vs. Freighter Bots

| Feature                    | Ship AutoPylot                                                            | Recon Probe                                                                      | Freighter Bot                                                           |
| -------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Primary modules            | `pybot.v1` (`ship`, `cargo`, `exchange`, `flight`, `notes`, enums, verbs) | `pybot.v1.probe` (`recon`, `log`, `notes`) + `pybot.{telemetry,sensors,nav,log}` | `pybot.v1.freighter` (`route`, `trade`, `log`, `notes`)                 |
| Debugging hooks            | `pybot.v1.debug` (`breakpoint`, `watch`, `dump_memory`)                   | `pybot.v1.debug` (`breakpoint`, `watch`, `dump_memory`)                          | `pybot.v1.debug` (`breakpoint`, `watch`, `dump_memory`)                 |
| Standard modules           | `math`, `random`                                                          | `math`, `random`                                                                 | `math`, `random`                                                        |
| Instruction budget per run | `10,000`                                                                  | `2,000`                                                                          | `2,000`                                                                 |
| Call depth / Allocations   | `64` frames / `10,000` allocations                                        | `64` frames / `10,000` allocations                                               | `64` frames / `10,000` allocations                                      |
| Persistent JSON memory     | `64 KB` per run (`memory` dict or `notes`)                                | `64 KB` per probe (`notes` or `memory`)                                          | `64 KB` per freighter (`notes` or `memory`)                             |
| Fog of war                 | Sees only revealed systems, scanned bodies, and open port screens         | Sees only its current system, visible edges, and scanned bodies                  | Sees only its own port's quotes, the lanes out of it, and its own cargo |

## Where to Go Next

- **[Language & Keywords](LANGUAGE.md)** — Supported Python 3.12 syntax, full 35-keyword matrix, explicit import rules, builtins, collection copying rules, and the post-v1 language ladder.
- **[PyBotVM Runtime](VM.md)** — How the parser, static checker, tree-walking VM, PlayKit planner, budgets, rollback rules, and fault types work.
- **[PlayKit & Game API](API.md)** — Complete guide to `pybot.v1`, string-valued enums (`Element`, `Phase`, `Safety`, `ProbeTier`), ship convenience methods, commands, queries, helpers, and Recon Probe virtual libraries.
- **[Example Scripts](EXAMPLES.md)** — Ready-to-run, statically checked AutoPylot and Recon Probe scripts covering mining, scouting, trading with memory, and probe exploration.
- **[PyBot IDE & Controls](IDE.md)** — How to develop and step-test scripts in the desktop PyBot IDE and run them via **Comms → PyBot** or StarBot commands.
- **[Typed API Reference](reference/commands.md)** — Auto-generated signatures, parameter types, units, and invariants rendered directly from `pybot-stubs/`.
