# PyBot code quality guard

**Goal [Owner]:** the cleanest, purest, most functional code in the repository. No `useEffect`, no
"reactive" tricks, and no hook that the spec does not need. Every exception is **approved by the owner**,
one at a time, and the count of exceptions starts at zero.

This file is the design of the guard that enforces it. It was reviewed interactively with the owner on
2026-12-16; the answers are decisions PB-110 to PB-135 in [DECISIONS.md](DECISIONS.md). Items the owner did
not decide are tagged **[Proposed]**.

## What is covered

| Code                                                                                | Rule set                                                                                   |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `src/pybot/**` (language, VM, host, runner): pure TypeScript, no React              | Full functional rules, hard zeros, size budgets                                            |
| `src/pybot-ide/**`, `pybot-ide/**` (the IDE): React                                 | Everything above, plus the hook allowlist and the imperative-mount counter                 |
| `scripts/pybot/**`, `tests/pybot/**`, `*.test.ts` under `src/pybot*`                | Hard zeros (no `any`, suppressions, `as`, `!`). Tests may use `let` and loops              |
| Phase 8 glue inside the mobile game ([PLAN.md](PLAN.md#phase-8-mobile-integration)) | **Zero new effects** (PB-119); the game's own existing effect baseline must not rise       |
| The Peggy-generated parser                                                          | Excluded by path from lint and counters; proved by regeneration instead [Proposed, PB-121] |

## Three kinds of limit

| Kind               | Meaning                                                                                                                             | How it changes                                                                               |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| **Hard zero**      | A hit fails the build. There is no baseline to raise.                                                                               | Only by editing the guard or lint config itself on a `guards/` or `lint/` branch             |
| **Ratcheted zero** | A baseline of **zero** per file. A hit above the baseline fails the build. Each baseline entry carries a written reason [Proposed]. | A `guards/` PR you review edits `scripts/guards/pybot-ratchet-baseline.json` [Owner, PB-112] |
| **Budget**         | A size or complexity ceiling per function and file.                                                                                 | Lint config on a `lint/` branch                                                              |

The guard judges a PR with the **base branch's** copy of the baseline, so a PR cannot raise its own limit
(PB-095, the same rule as the scope guard). Because the guard files are protected, raising a limit is always a
visible `guards/` PR for you to approve, and the code PR that needs it can only merge afterwards.

## Hard zeros [Owner, PB-118]

Applied to all PyBot code, **including test files**:

| Pattern                                                                    | Enforced by                                                                                                                                                                                  |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `eslint-disable` comments, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck` | `@typescript-eslint/ban-ts-comment`, `eslint-comments/no-use`-style rule, and the AST counter                                                                                                |
| `as` type assertions (except `as const`) and `!` non-null                  | `@typescript-eslint/consistent-type-assertions` (`never`), `no-non-null-assertion`, and the counter                                                                                          |
| `any`                                                                      | `no-explicit-any` and the `no-unsafe-*` family (already on)                                                                                                                                  |
| `for`, `while`, `do` loops outside `src/pybot/vm/**`                       | `functional/no-loop-statements`. Use `map`, `filter`, `reduce`, recursion. The evaluator keeps real loops because Python `while` needs one and recursion would overflow the JavaScript stack |

At the start of the program the repository-wide ratchet allows 7 `eslint-disable`, 89 `as` and 1 `!`;
PyBot allows none of them.

## Ratcheted zeros (approved one at a time)

All baselines start at **zero**. `src/pybot-ide` is the only PyBot folder with React, so the React counters
cover it and the Phase 8 glue; `src/pybot` imports no React at all (PB-016).

| Counter                                 | Counts                                                                                                          | Why                                                                                                   |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `useEffect`                             | calls of `useEffect`, `React.useEffect`, and any alias of either                                                | Owner: approve every one                                                                              |
| `useLayoutEffect`, `useInsertionEffect` | same                                                                                                            | Same reason; they are effects                                                                         |
| `refCallback`                           | JSX `ref` props whose value is a function or a function reference ("imperative mounts") [Owner, PB-116]         | A ref callback is an effect in disguise; the editor is the first one the owner is expected to approve |
| `hookNotOnAllowlist`                    | any call of a `use*` function imported from React that is not on the allowlist below                            | "Any other hook that is unnecessary"                                                                  |
| `contextOrMemo`                         | `createContext`, `useContext`, `memo`, `forwardRef`, `useImperativeHandle`, `useMemo`, `useCallback`            | Props and plain functions are enough; React Compiler is not enabled, so these only add noise          |
| `throwSite`                             | `throw` statements (cap: the one in `vm/fault.ts`)                                                              | One throw boundary [Owner, PB-115]                                                                    |
| `catchSite`                             | `try/catch` (cap: the one in `vm/run.ts`)                                                                       | Same                                                                                                  |
| `mutableBinding`                        | `let` declarations and reassignments (cap: the meter only)                                                      | Functional core [Owner, PB-113]                                                                       |
| `mutation`                              | array and object mutation calls and index or property assignment on existing values (cap: the same named files) | Same                                                                                                  |
| `moduleLevelState`                      | module-level bindings that are not `const` or not frozen                                                        | No hidden singletons                                                                                  |

Counting is **by TypeScript AST**, not regex (PB-120): the repository's existing `effectBudget.mjs` scans
text for `useEffect(`, so `React.useEffect(`, an alias or a name held in a variable would slip through. The
new `scripts/guards/pybotRatchet.mjs` parses each file with the TypeScript compiler API, which is already a
dev dependency, and resolves import aliases.

Baseline file `scripts/guards/pybot-ratchet-baseline.json` [Proposed shape]:

```json
{
  "useEffect": {},
  "refCallback": {},
  "throwSite": {
    "src/pybot/vm/fault.ts": { "count": 1, "reason": "the single fault boundary, PB-115" }
  },
  "catchSite": {
    "src/pybot/vm/run.ts": { "count": 1, "reason": "the single fault boundary, PB-115" }
  }
}
```

An entry without a non-empty `reason` fails the guard. The baseline is keyed by file, so an approved
exception cannot be moved to another file without another approval.

Failure message example: `src/pybot-ide/Panel.tsx: useEffect count 1 is above the baseline 0. PyBot allows
no effects. Use one of the effect-free techniques in docs/pybot/QUALITY.md, or ask the owner to approve an
exception through a guards/ PR.`

## The hook allowlist for the IDE [Owner, PB-110]

| Allowed without approval                     | Notes                                                                                                                      |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `useReducer`                                 | The one place the IDE's state lives: a pure reducer from `src/pybot-ide/state/`                                            |
| `useState`                                   | Small local UI state only                                                                                                  |
| `useSyncExternalStore`                       | For reading an external source, if one is ever needed                                                                      |
| `use` (React 19) and `useId` [Owner, PB-135] | `use` reads a promise the entry created, which makes effect-free initial loading possible; `useId` gives labels stable ids |

Everything else imported from React is `hookNotOnAllowlist` or `contextOrMemo`, ratcheted at zero.
`useRef` is **not** allowed: CodeMirror's view is created in the ref callback and held by the editor itself.

### Reactive hygiene (lint, all errors) [Proposed]

- Every rule of `eslint-plugin-react-hooks` v7 stays on (the repository already enables them as errors), including
  `set-state-in-render`, `purity`, `refs` and `immutability`.
- `react/no-array-index-key`, `react/no-unstable-nested-components`, `react/jsx-no-leaked-render`,
  `react/no-danger`, `react/jsx-no-useless-fragment`.
- A small local rule bans `useState(props.x)` and `useState(() => derive(props))`: **state may not be
  copied from props**. Use the prop, or a `key` to reset.
- `no-restricted-imports` bans `rxjs`, `events`, and any observable or event-emitter library; the IDE has
  one state container, not a reactive graph.
- `window`, `document`, `localStorage`, `indexedDB` and `navigator` are allowed only in `pybot-ide/main.tsx` and
  `src/pybot-ide/io/**` (the imperative shell, below).

## How the IDE works with no effects

The architecture is **functional core, imperative shell**. Every row is something an effect would usually do,
and what replaces it:

| Need                                             | Effect-free technique                                                                                                                                                           |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Load saved scripts at start                      | `main.tsx` (the shell) starts the load and passes the promise to `<App initial={promise}>`; the root calls `use(promise)` under `Suspense`                                      |
| Save scripts after a change                      | The event handler that dispatches also calls `io/saveLibrary(...)`; tests use `fake-indexeddb`                                                                                  |
| Attach CodeMirror to the page                    | One counted ref callback in `CodeEditor.tsx`, approved by the owner as the first exception                                                                                      |
| Keep the editor text and the app state in step   | CodeMirror owns the text. Its `updateListener` dispatches `edited` to the reducer. The reducer never pushes text back; loading another script remounts through `key={scriptId}` |
| Show Check errors                                | CodeMirror's `linter` extension calls the pure `check(source)` with a built-in delay and dispatches the result for the Problems list                                            |
| Trial run, Step, Fork, Import, Export, Copy dump | Event handlers: call pure functions, then dispatch the result                                                                                                                   |
| Keyboard shortcuts                               | CodeMirror keymap and `onKeyDown` on the focused element; no global listeners                                                                                                   |
| Derived values (counts, labels, "can run?")      | Computed during render by pure functions. No `useMemo`, no derived state                                                                                                        |
| Timers, polling, animation                       | None. Nothing in the IDE needs wall time                                                                                                                                        |

`src/pybot-ide` therefore needs about one `useReducer`, one `use` and one counted ref callback. If a story finds a
case this table does not cover, it **stops and asks** instead of adding an effect.

## Functional rules for `src/pybot` [Owner, PB-113 to PB-115, PB-117]

Implemented with **`eslint-plugin-functional`** [Owner, PB-114], a dev-only dependency that is never shipped.
It is a protected-config change, so it lands on a `lint/` branch and joins the dependency allowlist of the scope
guard. If it cannot be made to work with ESLint 9 flat config and type-aware rules, the fallback is local rules in
`eslint-rules/` (decision recorded, no new decision needed).

Rule set (exact options settle in story S0c-2 and need the owner's glance if any rule is loosened):

| Rule                                                                                  | Setting                                                                                                     |
| ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `functional/no-let`                                                                   | Error. Off only for the confined files below                                                                |
| `functional/immutable-data`                                                           | Error. Off only for the confined files                                                                      |
| `functional/prefer-readonly-type`, `functional/prefer-immutable-types`                | Error (parameters and returns `ReadonlyDeep`); type-aware, scoped to PyBot globs to protect lint time       |
| `functional/no-classes`, `functional/no-this-expressions`                             | Error                                                                                                       |
| `functional/no-throw-statements`, `functional/no-try-statements`                      | Error. Off only in `vm/fault.ts` (`raise`) and `vm/run.ts` (the one catch)                                  |
| `functional/no-loop-statements`                                                       | Error outside `src/pybot/vm/**` and test files                                                              |
| `functional/no-return-void`, `functional/no-expression-statements`                    | Considered and **not** enabled: they fight with I/O in the shell. Revisit in S0c-2 if cheap                 |
| `@typescript-eslint/switch-exhaustiveness-check`                                      | Error. Every AST node kind and every action must be handled, so the language allowlist cannot silently leak |
| `no-param-reassign` (props), `no-restricted-syntax` (enum, namespace, default export) | Error                                                                                                       |

Other conventions: errors cross module boundaries as `Result` values; dispatch is by lookup table, not long
`switch` statements; types are `readonly` by default; no `Date`, `Math.random`, `fetch`, `eval`, `Function`,
timers or storage in `src/pybot`.

### Size budgets [Owner, PB-117]

| Budget                | Value                                     |
| --------------------- | ----------------------------------------- |
| Lines per function    | 40 (blank lines and comments not counted) |
| Cyclomatic complexity | 8                                         |
| Nesting depth         | 3                                         |
| Lines per file        | 250                                       |
| Parameters            | 4                                         |
| Nested ternaries      | none                                      |

These are stricter than the repository's (components 150 / 10 / 4, other code 200 / 20 / 5). They force table
dispatch for node kinds: one small function per Python node, registered in a lookup table.

## Confined exceptions [Owner]

Some mutation is part of the specification. Each lives in one named file, behind a tiny interface, with a
baseline entry and a reason:

| File                                        | Mutable thing                                                            | Status                                                                               |
| ------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| `src/pybot/vm/meter.ts`                     | The instruction and allocation counters of one run                       | **Approved up front** [Owner, PB-113]                                                |
| `src/pybot/vm/fault.ts`                     | The one `throw` (`raise`)                                                | **Approved up front** [Owner, PB-115]                                                |
| `src/pybot/vm/run.ts`                       | The one `try/catch`                                                      | **Approved up front** [Owner, PB-115]                                                |
| `pybot-ide/main.tsx`, `src/pybot-ide/io/**` | The imperative shell: `createRoot`, IndexedDB, file and clipboard access | Accepted: any I/O has to live somewhere, and it is not a mutation exception [PB-134] |

### Finding F1 (resolved): no mutable heap [Owner, PB-125, PB-126]

Python lists and dicts can be shared by several names, which seemed to need a mutable heap. The owner chose the
other route: **copy on every update using native immutable JavaScript values**. There is no `heap.ts`, and the
only confined mutation left is the run's meter. Copying stays safe for the iPhone because of the
`copiedElements` budget, and Python's answers stay identical because the Check rejects any program that could
observe sharing ([LANGUAGE.md](LANGUAGE.md#collections-are-copied-on-update-owner-pb-125-pb-126)). The
`random` generator already threads an immutable state, so it needs no exception either.

## Checks that keep the guard honest

| Check               | What it proves                                                                                                                                                  |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rule fixtures       | For every ESLint rule, a pair of files that must fail and must pass, run with `RuleTester`                                                                      |
| Ratchet guard tests | A table: baseline x source snippet x verdict (aliases, `React.useEffect`, member calls, ref callbacks, missing reason, moved file, base-vs-head baseline)       |
| Meta test           | A test fails if any entry of the baseline JSON is non-zero without a reason, or if a counted pattern exists in the code but not in the baseline                 |
| Canary              | A deliberately bad fixture under `scripts/guards/__fixtures__/` is linted in CI and must produce the expected failures, so a broken config cannot pass silently |
| Scope guard         | PyBot lint and guard files are guardrail files, so only `guards/` and `lint/` branches edit them                                                                |

## Costs and risks (stated plainly)

- **Lint time.** Type-aware functional rules are slow. They are scoped to PyBot globs and run in the existing
  `Lint & Format` job.
- **Strictness will cause friction.** The owner invited adjustment: a rule that blocks a genuine need is
  loosened by a `lint/` PR **with a reason in the PR**, never by a suppression comment (hard zero).
- **Copying cost.** Immutable code copies data. Outside the VM that is fine, because the parser, Check, host and
  fingerprint have small, capped inputs. Inside the VM every copy is charged to `copiedElements` (PB-127), which
  must be proven on a mid-range iPhone-class budget in Phase 5 before the 200,000 limit is final.
- **The generated parser** would fail every rule, which is why it is excluded by path and verified by
  `npm run pybot:sync -- --check` instead.
- **`eslint-plugin-functional`** is a third-party dev dependency (release cadence, flat-config support). The
  fallback above covers it.
