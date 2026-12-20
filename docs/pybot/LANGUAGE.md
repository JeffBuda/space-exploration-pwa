# The PyBot language

PyBot runs a **strict subset of Python 3.12** [Owner, PB-040]: every program it accepts is valid CPython
3.12 and gives the same result there (with the game's globals stubbed). Where it cannot match, it
rejects the program when you press Check, or faults while it runs. It never gives a different answer.

You do not need to know Python to read this file. Each rule says what Python does and what PyBot does.

## 1. Pipeline

```mermaid
flowchart LR
  src["source text"] --> lim["size and line limits"]
  lim --> ind["indentation pre-pass<br/>(tabs rejected, INDENT/DEDENT tokens)"]
  ind --> peg["Peggy parser<br/>(generated, committed)"]
  peg --> ast["AST"]
  ast --> chk["Check<br/>(allowlist, names, imports, scopes)"]
  chk --> prog["Program"]
  prog --> vm["tree-walking VM<br/>(budgets, values, builtins)"]
```

| Stage    | What it does                                                                                                                                                                                 | Size                                |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| Limits   | Rejects sources over 32 KB or 2,000 lines, and any line over 200 characters [Owner, PB-142]                                                                                                  | 20 lines                            |
| Pre-pass | Python marks blocks by indentation, which a grammar cannot see. This turns leading spaces into `INDENT` and `DEDENT` tokens. Tabs are an error [Proposed, PB-052]                            | about 80 lines                      |
| Parser   | A Peggy grammar file produces the parser. The generated file is committed, so there is no runtime dependency and `npm run pybot:sync` plus a freshness check keep it current [Owner, PB-041] | about 250 grammar lines             |
| AST      | A typed tree. Every node has `kind`, a source range (line, column, end line, end column) and children                                                                                        | types only                          |
| Check    | Walks the AST: allowlist, imports, name scopes, arity of known functions, `main` exists, no tabs, nesting depth                                                                              | about 400 lines                     |
| VM       | A tree-walking evaluator. It counts instructions and allocations and enforces every limit                                                                                                    | the largest part, about 1,500 lines |

A tree-walker is chosen over bytecode because it is the least code and the easiest to test against CPython
[Proposed]. The instruction budget makes speed predictable, and the 64-frame limit keeps JavaScript's own
stack safe.

**Parse wide, run narrow** [Delegated, PB-042]. The grammar recognises most of Python's everyday syntax, so a
`lambda` or an f-string parses into a named node and Check reports "lambda is not supported yet in PyBot
v1" instead of "syntax error". The **allowlist** (a typed set of node kinds) says what actually runs. The
ladder in section 8 adds one entry at a time.

Parser safety [Proposed]: the grammar limits expression nesting to 32 levels and the pre-pass limits
block nesting to 16, so a source of `((((...` cannot freeze the page. Peggy's result cache stays off, and
the parser is tested with a nesting-bomb corpus ([SAFETY.md](SAFETY.md#adversarial-corpus)).

## 2. What v1 runs

| Group       | Allowed                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Statements  | assignment `x = 1`, tuple unpacking `a, b = b, a`, augmented `+= -= *= //= %=` (and `/=`), `if/elif/else`, `while`, `for x in ...`, `def`, `return`, `break`, `continue`, `pass`, expression statements, `import`, `from ... import`                                                                                                                                                              |
| Expressions | literals (int, float, str, `True`, `False`, `None`; decimal numbers may use `_` between digits, as in `1_000`), names, `+ - * / // % **`, unary `- + not`, `== != < <= > >=` (comparisons may chain, as in `0 < x < 10`), `and or`, `in`, `not in`, `is None`, `is not None`, calls, indexing `x[i]`, attribute access `x.y`, list, tuple and dict literals, parentheses                          |
| Not in v1   | keyword arguments and defaults, comprehensions, ternary `a if c else b`, lambda, f-strings, generator expressions, slicing `x[1:3]`, `try/except`, `with`, `class`, `global`, `nonlocal`, nested `def`, `del`, `assert`, bitwise operators, `async`, `yield`, walrus `:=`, decorators, `;`, backslash continuation, triple-quoted strings, hex/octal/binary numbers (`0xFF`, `0o7`, `0b1`), `set` |

Everything under "Not in v1" is **parsed** where the grammar knows it and reported by Check with a plain
message and a pointer to the ladder. Tabs and non-ASCII source characters outside strings and comments are
rejected [Proposed].

### The program shape [Owner, PB-133]

```python
import math                      # whitelisted imports first

WARP_RESERVE = 5                 # constants at the top level

def main():                      # the entry point; no parameters
    if ship.energy < WARP_RESERVE:
        return None
    return warp()
```

Only `import`, `from ... import`, `def` and constant assignments are allowed at the top level. `main` must
exist and take no arguments. Each run executes the top level once and then calls `main()`.

## 3. Values

| Python type | PyBot | Notes                                                                                                  |
| ----------- | ----- | ------------------------------------------------------------------------------------------------------ |
| `NoneType`  | yes   | `None`                                                                                                 |
| `bool`      | yes   | `True`, `False`. As in Python, `True == 1` and `True + 1 == 2`                                         |
| `int`       | yes   | A checked 53-bit integer: any result outside +/-(2^53 - 1) faults with `OverflowError` [Owner, PB-045] |
| `float`     | yes   | IEEE double. `inf` and `nan` can appear; `nan` and `inf` cannot be stored in `memory`                  |
| `str`       | yes   | Immutable. At most 64 KB per string [Proposed]                                                         |
| `list`      | yes   | At most 10,000 items [Proposed]                                                                        |
| `tuple`     | yes   | A real immutable type, distinct from `list` [Proposed, PB-046]                                         |
| `dict`      | yes   | Insertion ordered. Keys are `str` or `int` only [Owner, PB-136]                                        |
| records     | host  | Read-only objects with dot access (`ship.energy`), not Python classes [Owner, PB-047]                  |
| commands    | host  | Values built by `warp()`, `buy("Fe", 3)`. Building one has no effect                                   |
| functions   | yes   | `def` only; passed by name. No closures in v1                                                          |

Because PyBot's `int` and `float` look the same in JavaScript, the VM tags each number so that
`4 / 2` prints `2.0` and `4 // 2` prints `2`, as in Python [Proposed].

### Python rules that surprise newcomers (PyBot follows all of them)

| Rule                                                                                                                | Example                                                          |
| ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Indentation is the block structure. Mixing tabs and spaces is the classic error, so tabs are banned                 | `if x:` then four spaces for the body                            |
| `/` always gives a float                                                                                            | `7 / 2 == 3.5`, `4 / 2 == 2.0`                                   |
| `//` rounds **down**, toward minus infinity                                                                         | `-7 // 2 == -4`                                                  |
| `%` takes the sign of the divisor                                                                                   | `-7 % 3 == 2`                                                    |
| `round` rounds halves to the nearest **even** number                                                                | `round(0.5) == 0`, `round(1.5) == 2`, `round(2.5) == 2`          |
| `bool` is an `int`                                                                                                  | `True + True == 2`                                               |
| `1 == 1.0` is `True`, but `1 is 1.0` is not usable here                                                             | `is` works only with `None`                                      |
| Falsy values: `None`, `False`, `0`, `0.0`, `""`, `[]`, `()`, `{}`                                                   | `if not cargo_list:`                                             |
| `and` and `or` return one of their operands, not necessarily a bool                                                 | `0 or 5 == 5`                                                    |
| Assigning to a name anywhere in a function makes it local for the **whole** function                                | reading it before assigning is an `UnboundLocalError`            |
| A function that never returns gives `None`                                                                          | `main` may simply end                                            |
| Dict keys `1`, `1.0` and `True` are the same key in Python                                                          | PyBot allows only `str` and `int` keys, so the trap cannot occur |
| A chained comparison `a < b < c` means `a < b and b < c`, with `b` evaluated once, stopping at the first false link | `0 < energy < 10`                                                |
| `1_000` is the number 1000; underscores may sit only between digits                                                 | `1_000.5` is fine, `1__0` and `1_` are syntax errors             |
| `x ** y` with integers stays an integer                                                                             | `2 ** 10 == 1024`                                                |

### Numbers in detail [Owner, PB-138]

- `+ - *` on ints stay ints and are range-checked after every operation.
- `**` accepts an `int` base and an `int` exponent of 0 or more only, and uses exact integer
  multiplication. Floats and negative exponents fault with a message that suggests `math.sqrt` or plain
  multiplication. Reason: V8 (Chrome) and JavaScriptCore (iPhone Safari) may differ in the last bit of
  `Math.pow`, which would make one script behave differently on two devices.
- `/` and `//` and `%` by zero raise `ZeroDivisionError`.
- `round(x)` takes one argument and returns an `int`. `round(x, n)` is rejected.
- `int(x)` truncates toward zero. `int("12")` parses a strict decimal string, and anything else is a
  `ValueError`. `float("1.5")` likewise.
- `str(1.0)` is `1.0` and `str(1e16)` is `1e+16`: PyBot ships its own float-to-text routine that uses the
  shortest round-trip digits and Python's layout rules, and the golden corpus pins hundreds of values.
- Comparing an `int` with a `float` is exact for all ints PyBot can hold.

### Collections are copied on update [Owner, PB-125, PB-126]

In Python a list or dict is one object that several names can share:

```python
a = [1, 2]
b = a          # b and a are the same list
b.append(3)    # so a is now [1, 2, 3] as well
```

PyBot does **not** keep one shared object. Every update (`x[i] = v`, `x.append(v)`, `x += [v]`, `d.update(...)`)
builds a **new** native immutable value (a JavaScript array or `Map`) and rebinds the name, so nothing in the VM
is ever mutated in place. To keep PyBot's answer identical to Python's, the **Check rejects any program where the
difference could show**, with a plain message such as "`b` and `a` would share one list; PyBot copies lists, so
this program could give a different answer than Python".

The rule (story S2-8, `src/pybot/check/alias/`). A list or dict is **changed in place** by a method that changes it
(`append`, `extend`, `pop`, `sort`, `update`, ...), an item store (`x[i] = v`), `x += ...` on a list, and
`random.shuffle(x)`. Check refuses a program unless every in-place change meets **all** of these:

- **Fresh, and only one way to reach it.** The change goes through a plain local name, and every value that
  name is ever set to is _new_: a display (`[]`, `{}`, `(...)`), `list(...)`, `dict(...)`, `tuple(...)`,
  `sorted(...)`, `x.copy()`, a `+` or `*` expression, a number, a string, or `None`. A name set from another name
  (`y = x`), an item (`y = x[0]`), a loop variable, a call result, a host value (`ship.cargo`), a parameter, `a or b`
  or a module-level constant is not fresh, so changing it in place is refused. The rule is flow-insensitive: one
  non-fresh binding anywhere in the def is enough, even if the name is later set to a fresh list.
- **Never kept a second time.** A name that is changed in place may not be stored in a list, tuple or dict display,
  appended or assigned into another container, passed to a function of the script, held as a `keys()`, `values()` or
  `items()` view, or stored into `memory`. Reading it is fine: `x[i]`, `x.get(k)`, `len(x)`, `k in x`,
  `for item in x`, `sorted(x)`, `list(x)`, `sum(x)`, `print(x)`. Returning it is fine when the return is the last thing
  the def does and does not also change it. Keep a copy instead: `list(x)`.
- **One level only.** A list or dict that sits inside another (`xs[0].append(v)`, `d["a"][0] = v`) is never
  changed in place, because another name could be holding it. Write the whole new value back:
  `xs[0] = xs[0] + [v]`.
- **Not while a loop is reading it.** A list or dict is not changed inside a `for` loop over that name, its
  `keys()`, `values()` or `items()`, or `enumerate`, `zip` or `reversed` of it. Loop over `list(x)`.
- **Not in the same statement as another use.** `v = xs + [xs.pop()]` reads `xs` before the change and Python and
  PyBot would add the two at different moments, so the change needs a line of its own.
- **Not a parameter or a module-level value, and not a temporary.** A def may build and return a new collection
  but may not change one that was passed in or defined outside it, and `d.get(k).append(v)` (a change that is not behind a
  plain name) is refused.
- **`memory` is special but safe.** `memory[key] = value` and `memory[key].append(...)`, `memory[key][i] = v` are
  allowed (one level, through the host's name), and the bare name `memory` may not be assigned, passed or returned.
  While a script changes `memory[key]` in place, no other line may keep a second reference to that item
  (`x = memory[key]`, `[memory[key]]`, `return memory[key]`) or store a value that something else could share
  (`memory[key] = path`); copy with `list(memory[key])` or store a new value. `memory.update(...)`, `dict(memory)`
  and `memory.values()` are refused for the same reason. A computed key (`memory[k]`) counts as any key.

Every refusal names the binding or path and offers a fix that Check accepts (for example `row_copy = list(row)` or
`for item in list(xs):`). The cost of the rule is some safe scripts that are refused: the rule does not follow the
order of statements, so it also refuses `grid.append(row)` after `row` was changed, and a helper that only reads its
argument still counts as keeping it. Copy with `list(...)` or `dict(...)` in those places. A `+=` on a name that Check
cannot prove holds a number, text or tuple (`e = ship.energy`, then `e += f`) is refused too, because a list would
be extended in place: write `e = e + f`, which is always legal and gives the same answer. Check does accept the `+=` when the right side is a number it can see
(a literal, `len(...)`, or a `-`, `/`, `//`, `**` or unary expression).

Proof: the hand-written charter and hostile tests (`src/pybot/check/alias*.test.ts`), a property test that compares
every accepted random script with a model of Python's shared references, and the differential fuzzer
(`npm run pybot:fuzz:diff -- --shapes aliasing`), which runs random sharing programs under CPython 3.12 and found
no accepted program that differs.

Cost: a copy of `n` elements is charged to the `copiedElements` budget (200,000 per run, [Proposed, PB-127]),
not to instructions, so ordinary scripts (hundreds of items) never notice it and a hostile one stops quickly.
If the fuzzer finds a hole in the rule that cannot be closed, v1 falls back to "no in-place changes": `xs = xs + [x]`
and `memory[key] = value` only (PB-126).

## 4. Names, scope and calls

- Lookup order: function locals, then the module's top-level names, then builtins and host globals.
  Local-versus-global is decided per function before it runs, as in CPython.
- Functions take positional arguments only in v1. Wrong argument counts raise `TypeError` with CPython's
  message shape.
- Recursion is allowed up to **64 frames**; the 65th raises `RecursionError`.
- Host globals (`ship`, `system`, ... `memory`) are always in scope. **Prelude helpers** (written in
  PyBot Python, listed in [API.md](API.md#3-helper-library)) come from the `pybot` module and need an import
  line, `from pybot import *` or `from pybot import trade_step` [Owner, PB-144]. A helper used without its
  import is a Check error that names the import to add.
- Assigning to a host global (`ship = 1`) is a Check error, not a shadowing: the host names are reserved.
  Assigning to a field (`ship.energy = 0`) is a `TypeError` because records are read-only.
- Only three modules import: `math` and `random` [Owner, PB-048] and `pybot`, the helper library [Owner, PB-144]:

```python
import math
import random
from math import sqrt, floor
from pybot import *
from pybot import trade_step, route_cost
```

## 5. Builtins

The owner confirmed this list on 2026-12-16, including `enumerate` and `print` [Owner, PB-139].

| Name                                                                                                                                        | Behaviour                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `len`, `abs`, `min`, `max`, `sum`, `range`                                                                                                  | As Python. `min`/`max` take one iterable or two or more arguments; no `key=` until the ladder           |
| `sorted(xs)`                                                                                                                                | Returns a new sorted list, stable, using Python's ordering rules. No `key=`/`reverse=` until the ladder |
| `int`, `float`, `str`, `bool`, `round`                                                                                                      | As section 3                                                                                            |
| `list`, `dict`, `tuple`                                                                                                                     | Constructors from an iterable (and `dict()` empty) [Owner]                                              |
| `any`, `all`, `zip`, `reversed`                                                                                                             | As Python, over lists, tuples, strings, dict views and `range` [Owner]                                  |
| `enumerate`                                                                                                                                 | As Python, yields `(index, item)` tuples                                                                |
| `print`                                                                                                                                     | Writes to the PyBot console, at most 20 lines of 200 characters per run, the rest dropped               |
| `isinstance`, `type`, `getattr`, `eval`, `exec`, `open`, `input`, `__import__`, `globals`, `locals`, `vars`, `dir`, `id`, `hash`, `compile` | Not available. Using one is a Check error                                                               |

One-time iterators [Proposed, S2-4]: `zip`, `enumerate` and `reversed` give an iterator that can be read once. Check accepts one only where it is read at once: in a `for` loop, or directly inside a consuming builtin (`list`, `tuple`, `dict`, `sorted`, `sum`, `min`, `max`, `any`, `all`, `zip`, `enumerate`, `reversed`). Holding one in a name, returning it, or passing it to any other call is the `iterator.kept` error.

Cost [Proposed, S2-4]: `len` reads a size, not items, so it is not charged per item, and `len(range(10**9))` is `10**9`. Other builtins are charged by the items they read. A `range` longer than 10,000 items cannot become a list or be summed (MemoryLimit), but a `for` loop over it runs one item at a time, within the instruction budget.

Methods [Owner, PB-050]:

| Type   | Methods                                                                                             |
| ------ | --------------------------------------------------------------------------------------------------- |
| `str`  | `join split upper lower strip startswith endswith replace` (positional arguments only)              |
| `list` | `append extend pop insert remove index count sort reverse` (`sort()` takes no key until the ladder) |
| `dict` | `get keys values items pop setdefault update`                                                       |

`d.keys()`, `d.values()` and `d.items()` return view objects: they iterate, have `len` and `in`, and
convert with `list()`. Indexing them is a `TypeError`, exactly as in Python. Changing a dict's size while
iterating it raises `RuntimeError`, as in Python.

## 6. The `random` and `math` modules

### `random` [Owner, PB-049]

CPython's Mersenne Twister (MT19937), re-implemented in about 150 lines of TypeScript with no dependency.
Because the algorithm is CPython's own, the same state gives the same numbers.

| Call                                     | CPython behaviour reproduced                                                                       |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `random.random()`                        | 53-bit float from two 32-bit draws: `(a >> 5, b >> 6)`                                             |
| `random.uniform(a, b)`                   | `a + (b - a) * random()`                                                                           |
| `random.randint(a, b)`, `randrange(...)` | `getrandbits(k)` with rejection (`_randbelow`). Non-integer arguments raise `TypeError` as in 3.12 |
| `random.choice(seq)`                     | `seq[_randbelow(len(seq))]`; an empty sequence raises `IndexError`                                 |
| `random.shuffle(list)`                   | Fisher-Yates from the end                                                                          |
| `random.sample(seq, k)`                  | The pool or set strategy CPython picks by size; `k` larger than the sequence raises `ValueError`   |

- **No `seed()` and no `Random()` class.** The scripts cannot reset the generator. A script that needs
  repeatability can use none of it, or keep its own counter in `memory`.
- The generator is seeded by the host once per activation from the run's game seed and the activation
  count, using CPython's `init_by_array` seeding. Its state (624 words and an index) is saved with the
  run, so a save and reload continues the same sequence. A faulted run rolls the state back.
- Draws cost 5 instructions each. A reproducible-replay test (same save, same actions, same numbers) is
  part of [TESTING.md](TESTING.md).

### `math` [Owner, PB-138]

`floor`, `ceil` (return `int`, fault past 2^53), `sqrt` (IEEE correctly rounded, so identical on every
engine), `fabs`, `inf`, `pi`. No `pow`, `exp`, `log`, `sin`, `cos`, because browsers may disagree by one bit.
`math.sqrt` of a negative number raises `ValueError`.

## 7. Memory

`memory` is a dict that survives between runs, saves and app restarts [Owner, PB-051].

- Allowed values: `None`, `bool`, `int`, finite `float`, `str`, `list`, `dict` with `str` keys. Tuples,
  records, commands, functions, `inf`, `nan` and `int`-keyed dicts **fault at the assignment** that
  stores them, with the line number. (Convert a tuple with `list(t)` first.)
- Total serialised size at most 64 KB, checked at the end of every run.
- A faulting run discards all of its changes to `memory`.
- Python code sees plain dicts and lists, so `memory["visited"].append("sol")` works. The VM keeps the
  stored copy untouched until the run commits, so a rollback is exact.

## 8. Budgets and limits

All numbers are fields of one `PYBOT_LIMITS` constant [Owner, PB-007, PB-053]; the first four are the
owner's.

| Limit                          | Value                                                       |
| ------------------------------ | ----------------------------------------------------------- |
| Instructions per run           | 10,000                                                      |
| Call depth                     | 64 frames                                                   |
| Collection allocations per run | 10,000 lists, tuples and dicts                              |
| Elements copied per run        | 200,000 [Proposed, PB-127]                                  |
| Memory                         | 64 KB serialised                                            |
| Source                         | 32 KB, 2,000 lines, 200 characters per line [Owner, PB-142] |
| One string, list or dict       | 64 KB of text, 10,000 items [Proposed]                      |
| Library                        | 25 scripts [Owner, PB-142]                                  |
| Console ring                   | 200 lines [Owner, PB-142]                                   |
| Heartbeat                      | 10 game-seconds [Owner, PB-140]                             |

### Instruction cost table [Proposed]

Phase 2 calibrates these with benchmarks; this is the starting point.

| Operation                                          | Cost                                                             |
| -------------------------------------------------- | ---------------------------------------------------------------- |
| Evaluating any expression or statement node        | 1                                                                |
| A call to a `def` function                         | 1 plus its body                                                  |
| A builtin or method over a collection of `n` items | 1 + `n / 8` rounded up                                           |
| `sorted`, `.sort()` of `n` items                   | 1 + `n` (n log n is not charged by item, to keep it predictable) |
| A native host query (for example `route_seconds`)  | its documented cost, 1 to 20                                     |
| Materialising one host record (lazy projection)    | 1 plus an allocation                                             |
| Copying a collection for an update                 | charged to the copy budget, not to instructions                  |
| One `random` draw                                  | 5                                                                |

Exceeding any limit raises a named fault (`BudgetExceeded`, `AllocationLimit`, `MemoryLimit`,
`RecursionError`) and the run is rolled back ([SPEC.md](SPEC.md#6-faults)).

## 9. Errors

Exception type names match CPython so the future `try/except` step behaves the same. Message text follows
CPython's shape but is not guaranteed byte-identical; only the type, the line and the column are tested for
equality. Faults report `file:line:col` and a call stack.

## 10. The ladder (after v1)

Each step adds one allowlist entry, its VM semantics, golden tests, adversarial cases and a TESTING matrix row
(a step is "done" only when all four exist). Order is by the value to a game script:

| Step | Adds                                                                                             | Why now                                              |
| ---- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| L1   | keyword arguments and default values, so `sorted(x, key=...)`, `max(x, key=...)`, `reverse=True` | Sorting by price or distance is the most common need |
| L2   | ternary `a if c else b`                                                                          | Short conditionals                                   |
| L3   | list and dict comprehensions, then generator expressions in `any`, `all`, `sum`, `min`, `max`    | Filtering lists                                      |
| L4   | f-strings                                                                                        | Readable `print`                                     |
| L5   | slicing `x[a:b]`                                                                                 | Take the first N                                     |
| L6   | triple-quoted strings; hex, octal and binary numbers                                             | Multi-line text, bit masks [Owner, PB-137]           |
| L7   | `lambda`                                                                                         | Needs L1 to be useful                                |
| L8   | `try/except` and `on_error(err)`                                                                 | Recover from rejected commands [Owner, PB-033]       |
| L9   | `wake_in(seconds)` with the reserved `wakeAt` slot                                               | Timed callbacks [Owner, PB-023]                      |
| L10  | nested `def` and closures, `global`                                                              | Structure                                            |

Until L1, the prelude supplies `sort_by(items, fn)`, `max_by`, `min_by` written in PyBot Python
([API.md](API.md#3-helper-library)).

## 11. Versioning [Owner, PB-146]

`languageVersion` is an integer saved with each snapshot. The ladder only adds features, so old scripts stay
valid. A saved snapshot from a newer version than the running game is refused with "update the game".
On load every saved script is Checked again: one that no longer passes is shown with its Check message and
stays inactive until it is edited. It is never run with changed behaviour.
