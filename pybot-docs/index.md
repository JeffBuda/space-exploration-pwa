# PyBot Documentation

Welcome to the player programming guide and typed API reference for **PyBot** in **Space Exploration PWA**.

PyBot lets you write deterministic **Python 3.12** scripts to automate both:

- **AutoPylot** — your ship's onboard automation script (navigating, scanning, mining, trading, running contracts, handling minigames, and launching probes).
- **Recon Probes** — autonomous unmanned probes (`recon_mk1`, `recon_mk2`, `recon_mk3`) that scout frontier systems, scan celestial bodies, and catalog Periodic Table elements while obeying strict fog of war.

You can write, test, and step through scripts on desktop in **[PyBot IDE](/space-exploration-pwa/pybot-ide/)** or run them directly inside the mobile game under **Comms → PyBot** and through **StarBot** chat commands.

## Quick Start: Your First AutoPylot Script

Every PyBot script uses **explicit imports** (no wildcard `import *` and no ambient game globals) and defines a zero-argument `main()` function that returns either a **command** or `None`.

```python
from pybot.commands import scan_system
from pybot.state import legal, ship, system


def main():
    if not system.scanned and "scan_system" in legal:
        return scan_system()
    print("At " + ship.location + " with " + str(ship.credits) + " credits")
    return None
```

What happens when this script runs:

1. PyBot runs the top-level imports once and calls `main()`.
2. If the current system has not been scanned yet and `"scan_system"` is legal, `main()` returns the `scan_system()` command value.
3. The host validates the command against the PlayKit intent ledger and applies it to the game engine.
4. Otherwise `main()` prints a status line to the PyBot console and returns `None` (idle until the next state change or 10-second heartbeat).

## AutoPylot vs. Recon Probes

| Feature                    | Ship AutoPylot                                                    | Recon Probe                                                                  |
| -------------------------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Primary modules            | `pybot.state`, `pybot.commands`, `pybot.queries`, `pybot.helpers` | `pybot.telemetry`, `pybot.sensors`, `pybot.nav`, `pybot.log`, `pybot.memory` |
| Debugging hooks            | `pybot.debug` (`breakpoint`, `watch`, `dump_memory`)              | `pybot.debug` (`breakpoint`, `watch`, `dump_memory`)                         |
| Standard modules           | `math`, `random`                                                  | `math`, `random`                                                             |
| Instruction budget per run | `10,000`                                                          | `2,000`                                                                      |
| Call depth / Allocations   | `64` frames / `10,000` allocations                                | `64` frames / `10,000` allocations                                           |
| Persistent JSON memory     | `64 KB` per run (`memory` dict or `pybot.memory`)                 | `64 KB` per probe (`pybot.memory`)                                           |
| Fog of war                 | Sees only revealed systems, scanned bodies, and open port screens | Sees only its current system, visible edges, and scanned bodies              |

## Where to Go Next

- **[Language & Keywords](LANGUAGE.md)** — Supported Python 3.12 syntax, full 35-keyword matrix, explicit import rules, builtins, collection copying rules, and the post-v1 language ladder.
- **[PyBotVM Runtime](VM.md)** — How the parser, static checker, tree-walking VM, PlayKit planner, budgets, rollback rules, and fault types work.
- **[PlayKit & Game API](API.md)** — Complete guide to the PlayKit read model, ship commands, read-only telemetry records, native queries, step helpers, and Recon Probe virtual libraries.
- **[Example Scripts](EXAMPLES.md)** — Ready-to-run, statically checked AutoPylot and Recon Probe scripts covering mining, scouting, trading with memory, and probe exploration.
- **[PyBot IDE & Controls](IDE.md)** — How to develop and step-test scripts in the desktop PyBot IDE and run them via **Comms → PyBot** or StarBot commands.
- **[Typed API Reference](reference/commands.md)** — Auto-generated signatures, parameter types, units, and invariants rendered directly from `pybot-stubs/`.
