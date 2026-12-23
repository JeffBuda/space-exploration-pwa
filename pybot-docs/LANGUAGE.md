# The PyBot Language & Keyword Support

PyBot executes a **strict, deterministic subset of Python 3.12**. Every program PyBot accepts is valid CPython 3.12 and produces the same result (given matching host stubs). Where PyBot cannot match CPython—such as unsupported syntax, shared collection mutation, or non-deterministic math—static **Check** rejects the script before it runs or the VM raises a named fault and rolls back.

## 1. Program Shape & Explicit Imports

Only `import`, `from ... import`, `def`, and top-level assignments are allowed at module scope. Every runnable script must define `def main():` taking zero parameters.

```python
import math
from pybot.v1 import Verb, legal, ship, warp

WARP_RESERVE = 5


def main():
    if ship.energy < math.floor(WARP_RESERVE):
        return None
    if Verb.WARP in legal:
        return warp()
    return None
```

### Explicit Import Rules (No Ambient Game Globals)

Only Python builtins are implicitly in scope. **All** host state records, commands, queries, helpers, and probe libraries must be imported explicitly:

- **Allowed:**
  - Named imports: `from pybot.v1 import Element, Phase, ship, mine, survey, warp`, `from pybot.v1.probe.recon import status`, `from pybot.v1.probe.log import info`
  - Module or submodule imports (with optional `as` alias): `import math`, `import random`, `import pybot.v1 as v1`, `from pybot.v1 import cargo`
- **Rejected (both by Check and defensively at runtime):**
  - Wildcard imports (`from pybot.v1 import *`, `from math import *`)
  - Relative imports (`from . import x`)
  - Non-top-level imports (imports inside `def`, `if`, or loops)
  - Non-whitelisted modules (`os`, `sys`, `json`, `time`, `importlib`, etc.)
  - Un-imported PyBot names (Check suggests the exact module to import from)

### Whitelisted Importable Modules

| Module                 | Exported Members                                                                                                                                                                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `math`                 | `floor`, `ceil`, `sqrt`, `fabs`, `inf`, `pi`                                                                                                                                                                                                                                                     |
| `random`               | `random`, `uniform`, `randint`, `randrange`, `choice`, `shuffle`, `sample`                                                                                                                                                                                                                       |
| `pybot.v1`             | Ship state records (`ship`, `system`, `universe`, `market`, `contracts`, `loans`, `probes`, `codex`, `finances`, `clock`, `minigame`, `legal`, `memory`), the ship verbs, native queries, helpers (`sort_by`, `max_by`, `min_by`, `survey`, `mine`, `trade`, `travel`), and the submodules below |
| `pybot.v1.enums`       | String-valued enums `Element`, `Phase`, `Safety`, `ProbeTier` (also exported on `pybot.v1`)                                                                                                                                                                                                      |
| `pybot.v1.cargo`       | `amount`, `free_space`, `sell_all`, `mine`                                                                                                                                                                                                                                                       |
| `pybot.v1.exchange`    | `is_open`, `highest_bid`, `quote`, `trade`                                                                                                                                                                                                                                                       |
| `pybot.v1.flight`      | `handle_interrupts`, `first_action`, `dock_if_possible`, `undock_if_docked`, `survey`, `travel`, `nearest_port`, `can_afford_trip`, `fast_forward`                                                                                                                                               |
| `pybot.v1.notes`       | `read`, `write`, `delete`, `write_if_max`, `increment`                                                                                                                                                                                                                                           |
| `pybot.v1.debug`       | `breakpoint`, `watch`, `dump_memory`                                                                                                                                                                                                                                                             |
| `pybot.v1.probe`       | Submodules `log`, `notes` (alias of `pybot.v1.notes`) and `recon`                                                                                                                                                                                                                                |
| `pybot.v1.probe.log`   | `info`, `warn`, `error`                                                                                                                                                                                                                                                                          |
| `pybot.v1.probe.recon` | `status`, `current_system`, `remaining_range`, `scan_system_and_bodies`, `advance`, `first_action`                                                                                                                                                                                               |

## 2. Python 3.12 Keyword Support Matrix

PyBot reserves all 35 Python 3.12 keywords (none may be used as variable or function names). The parser uses a **parse wide, run narrow** strategy: unsupported Python syntax parses cleanly so **Check** explains why it is unavailable in v1 and links to the [ladder](#10-the-ladder-after-v1).

| Keyword    | PyBot v1 Status | Notes                                                                                                                                                                                                     |
| ---------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `False`    | Supported       | Boolean literal (`bool` is a subclass of `int`: `False == 0`)                                                                                                                                             |
| `None`     | Supported       | Null singleton; valid return value from `main()`                                                                                                                                                          |
| `True`     | Supported       | Boolean literal (`True == 1`, `True + 1 == 2`)                                                                                                                                                            |
| `and`      | Supported       | Short-circuit boolean operator; returns deciding operand                                                                                                                                                  |
| `as`       | Supported       | Import alias (`import pybot.v1 as v1`, `from math import sqrt as root`)                                                                                                                                   |
| `assert`   | Not in v1       | Parsed and rejected by Check                                                                                                                                                                              |
| `async`    | Not in v1       | PyBot runs synchronously; rejected by Check                                                                                                                                                               |
| `await`    | Not in v1       | PyBot runs synchronously; rejected by Check                                                                                                                                                               |
| `break`    | Supported       | Exits enclosing `for` or `while` loop; rejected outside loops                                                                                                                                             |
| `class`    | Not in v1       | User classes are not supported; use dicts and helper functions                                                                                                                                            |
| `continue` | Supported       | Advances enclosing `for` or `while` loop; rejected outside loops                                                                                                                                          |
| `def`      | Supported       | Top-level function definitions only (no nested `def`, no decorators; supports default parameter values, keyword arguments and type annotations, which are checked as types and never enforced at runtime) |
| `del`      | Not in v1       | Use `.pop()` or rebuild a list/dict instead                                                                                                                                                               |
| `elif`     | Supported       | Chained conditional branch inside `if`                                                                                                                                                                    |
| `else`     | Partial         | Supported on `if`/`elif`; rejected on `for`/`while` loops and ternary `a if c else b`                                                                                                                     |
| `except`   | Not in v1       | Planned for Ladder L8                                                                                                                                                                                     |
| `finally`  | Not in v1       | Planned alongside exception handling                                                                                                                                                                      |
| `for`      | Supported       | `for x in iterable:` and tuple unpacking `for k, v in d.items():` (no `for ... else`)                                                                                                                     |
| `from`     | Supported       | Top-level `from <module> import <names>` only (no `*` and no relative `.` imports)                                                                                                                        |
| `global`   | Not in v1       | Planned for Ladder L10; persist shared state in `memory` instead                                                                                                                                          |
| `if`       | Supported       | Statement form `if cond:` (ternary expression `a if c else b` is Ladder L2)                                                                                                                               |
| `import`   | Supported       | Top-level whitelisted modules only                                                                                                                                                                        |
| `in`       | Supported       | Membership test (`x in seq`, `x not in seq`) and `for ... in` loops                                                                                                                                       |
| `is`       | Partial         | Allowed **only** with `None`: `x is None` and `x is not None`                                                                                                                                             |
| `lambda`   | Supported       | Inline anonymous functions (`lambda x, step=1: x + step`); supports read-only capture of non-reassigned enclosing locals                                                                                  |
| `nonlocal` | Not in v1       | Nested `def` and closures are Ladder L10                                                                                                                                                                  |
| `not`      | Supported       | Unary logical negation and `not in` / `is not None`                                                                                                                                                       |
| `or`       | Supported       | Short-circuit boolean operator; returns deciding operand                                                                                                                                                  |
| `pass`     | Supported       | No-op statement                                                                                                                                                                                           |
| `raise`    | Not in v1       | User-raised exceptions are not in v1                                                                                                                                                                      |
| `return`   | Supported       | Returns a value from a `def`; `main()` must return a command or `None`                                                                                                                                    |
| `try`      | Not in v1       | Planned for Ladder L8                                                                                                                                                                                     |
| `while`    | Supported       | Condition loop (no `while ... else`)                                                                                                                                                                      |
| `with`     | Not in v1       | Context managers are not in v1                                                                                                                                                                            |
| `yield`    | Not in v1       | Generators are not in v1                                                                                                                                                                                  |

### Statements, Expressions & Operators

| Category          | Supported in v1                                                                                                                                                                                                                                                                                             | Rejected in v1                                                                                                                                                                                                                                                  |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Statements        | Assignment (`x = 1`), tuple unpacking (`a, b = b, a`), augmented assignment (`+= -= *= /= //= %=`), `if`/`elif`/`else`, `while`, `for`, `def`, `return`, `break`, `continue`, `pass`, expression statements, `import`, `from ... import`                                                                    | `class`, `try`/`except`/`finally`, `with`, `del`, `assert`, `raise`, `global`, `nonlocal`, `async`/`await`, `yield`, nested `def`, decorators `@...`, loop `else`, `;` multi-statement lines                                                                    |
| Operators         | Binary `+ - * / // % **`, unary `- + not`, comparisons `== != < <= > >=` (including chained `0 < x < 10`), `and`, `or`, `in`, `not in`, `is None`, `is not None`                                                                                                                                            | Bitwise `& \| ^ ~ << >>`, matrix `@`, `**=`, walrus `:=`                                                                                                                                                                                                        |
| Literals & Syntax | `int`, `float`, single/double-quoted `str`, `True`, `False`, `None`, digit underscores (`1_000`, `1_000.5`), calls, keyword arguments & default parameter values, `lambda`, list comprehensions (`[x for x in xs if cond]`), indexing `x[i]`, attribute access `x.y`, list/tuple/dict literals, parentheses | Dict/set comprehensions and generator expressions, f-strings, slicing `x[1:3]`, triple-quoted strings, hex/octal/binary literals (`0xFF`, `0o7`, `0b1`), `set` literals, backslash line continuations, tabs for indentation, non-ASCII outside strings/comments |

## 3. Values, Numbers & Python Rules

| Type         | PyBot v1  | Notes                                                                                                             |
| ------------ | --------- | ----------------------------------------------------------------------------------------------------------------- |
| `NoneType`   | Yes       | `None`                                                                                                            |
| `bool`       | Yes       | `True`, `False` (`True == 1`, `True + True == 2`)                                                                 |
| `int`        | Yes       | Checked 53-bit signed integer; results outside `±(2**53 - 1)` raise `OverflowError`                               |
| `float`      | Yes       | IEEE 754 double; `inf` and `nan` can be computed but cannot be stored in `memory`                                 |
| `str`        | Yes       | Immutable Unicode text; max `64 KB` per string                                                                    |
| `list`       | Yes       | Ordered sequence; max `10,000` items                                                                              |
| `tuple`      | Yes       | Immutable sequence distinct from `list`; max `10,000` items                                                       |
| `dict`       | Yes       | Insertion-ordered mapping; keys must be `str` or `int` only (max `10,000` entries)                                |
| Host records | Read-only | Dot-access snapshots (`ship.energy`, `body.minable`); assigning a field raises `TypeError`                        |
| Commands     | Opaque    | Created by command calls (`warp()`, `buy("Fe", 3)`); creating one has no side effect until returned from `main()` |
| Functions    | Yes       | Top-level `def` functions; can be passed by name to helpers like `sort_by`                                        |

### Key Numeric & Evaluation Rules

- `/` always returns a `float` (`4 / 2 == 2.0`, `7 / 2 == 3.5`).
- `//` rounds toward negative infinity (`-7 // 2 == -4`).
- `%` keeps the sign of the divisor (`-7 % 3 == 2`).
- `**` accepts only an `int` base and non-negative `int` exponent using exact integer arithmetic (avoiding cross-browser `Math.pow` rounding drift). Use `math.sqrt(x)` or plain multiplication for floats.
- `round(x)` takes exactly one argument and uses Python's round-half-to-even (`round(0.5) == 0`, `round(1.5) == 2`, `round(2.5) == 2`).
- Falsy values are `None`, `False`, `0`, `0.0`, `""`, `[]`, `()`, and `{}`.
- Assigning to a name anywhere inside a `def` makes that name local for the entire function; reading it before assignment raises `UnboundLocalError`.

## 4. Collections Are Copied on Update (Aliasing Rules)

Inside PyBotVM, collections are stored as immutable values: every update (`x[i] = v`, `x.append(v)`, `x += [v]`, `d.update(...)`, `random.shuffle(x)`) builds a new copy and rebinds the local variable.

To guarantee PyBot **never** gives a different answer than CPython's shared-reference lists and dicts, **Check rejects any script where aliasing could become observable**:

- **Must be fresh:** In-place updates are only allowed on a plain local variable whose value is always newly constructed (`[]`, `{}`, `list(...)`, `dict(...)`, `sorted(...)`, `+`, `*`). You cannot mutate a parameter, module constant, host record field, or variable copied from another name (`b = a; b.append(1)` is rejected).
- **Never shared:** A variable you mutate in place cannot also be stored inside another list/dict, passed to a user function, or saved into `memory` directly—wrap it in `list(xs)` or `dict(d)` to make an explicit copy.
- **One level deep:** Nested mutations like `grid[0].append(1)` are rejected; write `grid[0] = grid[0] + [1]`.
- **Do not mutate while iterating:** Iterate over a copy (`for item in list(xs):`) if you mutate `xs` inside the loop.
- **Standalone statement:** Do not mix a mutating call with another read of the same variable on one line (such as `xs + [xs.pop()]`).
- **`memory` updates:** `memory[key] = value` and one-level `memory[key].append(...)` are allowed, provided you do not keep a second reference to `memory[key]` while mutating it (`copy = list(memory[key])` is fine).

## 5. Builtins & Methods

### Available Builtins (22)

| Builtin                                          | Behaviour                                                                                                                                                                                                                           |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `len`, `abs`, `min`, `max`, `sum`, `range`       | Standard Python behaviour (`min` and `max` support `key=` and `default=`)                                                                                                                                                           |
| `sorted` (`sorted(xs, key=None, reverse=False)`) | Returns a new stably sorted list (supports `key=` and `reverse=`)                                                                                                                                                                   |
| `int`, `float`, `str`, `bool`, `round`           | Type conversions and round-half-to-even (`round` takes 1 arg)                                                                                                                                                                       |
| `list`, `dict`, `tuple`                          | Collection constructors from an iterable (or empty)                                                                                                                                                                                 |
| `isinstance` (`isinstance(obj, class_or_tuple)`) | Checks whether `obj` matches a built-in type (`int`, `float`, `str`, `bool`, `list`, `dict`, `tuple`) or tuple of them (`bool` is a subclass of `int`)                                                                              |
| `any`, `all`                                     | Short-circuit truthiness checks over iterables                                                                                                                                                                                      |
| `zip`, `reversed`, `enumerate`                   | One-time iterators: must be consumed immediately in a `for` loop, list comprehension, or directly inside a consuming builtin (`list`, `tuple`, `dict`, `sorted`, `sum`, `min`, `max`, `any`, `all`, `zip`, `enumerate`, `reversed`) |
| `print`                                          | Writes to the PyBot console (up to `20` lines of `200` characters per run)                                                                                                                                                          |

### Unavailable Builtins (14 — Refused by Check)

`type`, `getattr`, `eval`, `exec`, `open`, `input`, `__import__`, `globals`, `locals`, `vars`, `dir`, `id`, `hash`, `compile`.

### Supported Methods

| Type   | Methods                                                                                                     |
| ------ | ----------------------------------------------------------------------------------------------------------- |
| `str`  | `join`, `split`, `upper`, `lower`, `strip`, `startswith`, `endswith`, `replace`                             |
| `list` | `append`, `extend`, `pop`, `insert`, `remove`, `index`, `count`, `sort(key=None, reverse=False)`, `reverse` |
| `dict` | `get`, `keys`, `values`, `items`, `pop`, `setdefault`, `update`                                             |

## 6. `math` and `random` Modules

### `math`

`math.floor(x)`, `math.ceil(x)`, `math.sqrt(x)`, `math.fabs(x)`, `math.inf`, and `math.pi`. Functions whose last bit can vary across JS engines (`sin`, `cos`, `exp`, `log`, `pow`) are intentionally excluded for cross-device determinism.

### `random`

Implements CPython 3.12's exact **Mersenne Twister (MT19937)** (`random`, `uniform`, `randint`, `randrange`, `choice`, `shuffle`, `sample`).

- Scripts cannot call `random.seed()` or construct `Random()`.
- The host seeds each AutoPylot or Recon Probe deterministically from the universe seed and persists its 624-word state across saves.
- A faulted run rolls the RNG state back to its pre-run state.

## 7. Persistent Memory

Every AutoPylot ship script and every Recon Probe owns a private persistent JSON dictionary (`64 KB` serialised limit):

- Ship scripts import `from pybot.v1 import memory` (read/write via `memory["key"] = value` and `memory.get("key", default)`).
- Probe scripts use the same `from pybot.v1 import memory`.
- **Allowed value types:** `None`, `bool`, `int`, finite `float`, `str`, `list`, and `dict` with `str` keys.
- Storing tuples, host records, commands, functions, `inf`, `nan`, or `int`-keyed dicts raises `MemoryTypeError`.
- If a run faults, all writes to `memory` during that run are rolled back automatically.

## 8. Source & Runtime Limits

See [PyBotVM Runtime — Budgets & Limits](VM.md#3-budgets-and-limits) for the complete limits table (`32 KB` source, `2,000` lines, `200` chars/line, `10,000` ship instructions / `2,000` probe instructions, `64` call depth, `10,000` allocations, `200,000` copied elements, `64 KB` memory).

## 9. Errors

Exception names match CPython 3.12 (`NameError`, `UnboundLocalError`, `TypeError`, `ValueError`, `IndexError`, `KeyError`, `AttributeError`, `ZeroDivisionError`, `OverflowError`, `RecursionError`, `SyntaxError`, `ImportError`), plus PyBot runtime faults (`ReturnTypeError`, `BudgetExceeded`, `AllocationLimit`, `MemoryLimit`, `MemoryTypeError`, `CommandRejected`, `NotYetSupported`). Every fault records its line, column, and call stack.

## 10. The ladder (after v1)

PyBot grows one verified language feature at a time so existing v1 scripts remain valid:

| Step | Feature                                                                              | Status / Motivation                                                                |
| ---- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| L1   | Keyword arguments and default parameter values (`sorted(xs, key=..., reverse=True)`) | **Supported** — `def`, `lambda`, `sorted`, `min`, `max`, `list.sort`               |
| L2   | Ternary conditional expression (`a if cond else b`)                                  | Concise inline value selection                                                     |
| L3   | List comprehensions (`[x for x in xs if cond]`); dict/set & generator expressions    | **List comprehensions supported**; dict/set/generator expressions remain planned   |
| L4   | f-strings                                                                            | Readable status and console logging                                                |
| L5   | Slicing (`xs[start:stop:step]`)                                                      | Selecting sub-routes or top-N candidates                                           |
| L6   | Triple-quoted strings; hex/octal/binary integer literals                             | Multi-line formatting and masks                                                    |
| L7   | `lambda` expressions                                                                 | **Supported** (with read-only enclosing local capture)                             |
| L8   | `try`/`except` and `on_error(err)`                                                   | Structured recovery from rejected commands                                         |
| L9   | `wake_in(seconds)`                                                                   | Timed wakeups between state changes                                                |
| L10  | Nested `def`, mutable closures, and `global`                                         | Modular script organization                                                        |
| L11  | Type annotations on `def` parameters and returns (`def f(symbol: Element) -> int:`)  | **Supported**: checked as types, never enforced at runtime; names must be imported |

`sort_by(items, fn)`, `max_by(items, fn)`, and `min_by(items, fn)` in `pybot.v1` remain supported alongside `sorted(..., key=...)`, `min(..., key=...)`, `max(..., key=...)`, and `lambda`.

## 11. Language Versioning

Each saved script stores `languageVersion` (currently `1`). Future ladder steps only add syntax and never alter the meaning of valid v1 programs. Every saved script is re-checked on load; if a script targets a newer `languageVersion` than the running game, the game refuses to activate it until updated.
