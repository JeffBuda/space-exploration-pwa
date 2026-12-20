# PyBot testing strategy

**There is no human or manual QA for this feature [Owner, PB-082].** Machines are the only testers, so every
claim the design makes about correctness needs an automatic oracle: something that can say "wrong" without a
person reading the output. This file says which oracle covers which claim, how each story proves itself, and
how old behaviour stays covered as the feature grows [Owner, PB-083].

## The pyramid

Cheap and fast at the bottom, slow and expensive at the top. Most bugs should die in the lower layers.

```mermaid
flowchart TB
  L10["L10 Browser UAT<br/>Playwright: IDE core flows, deployed-path smoke"]
  L9["L9 Acceptance<br/>reference script wins N fixed seeds headlessly"]
  L8["L8 Integration<br/>runner + real reducer + seeded universe, one scenario per verb"]
  L7["L7 Component and hook tests<br/>Vitest jsdom + Testing Library for the IDE"]
  L6["L6 Mutation testing<br/>Stryker on src/pybot, advisory, CI only"]
  L5["L5 Adversarial corpus<br/>hostile programs with exact expected faults"]
  L4["L4 Differential fuzzer<br/>random programs, PyBot versus CPython 3.12"]
  L3["L3 Property tests<br/>fast-check invariants"]
  L2["L2 Golden corpus<br/>programs plus CPython 3.12 output, committed"]
  L1["L1 Unit tests<br/>Vitest node, table driven"]
  L0["L0 Static<br/>tsc strict, ESLint, depcruise, knip, scope guard, registry parity"]
  L0 --> L1 --> L2 --> L3 --> L4 --> L5 --> L6 --> L7 --> L8 --> L9 --> L10
```

| Layer | Oracle (what says "wrong")                                         | Tool                                                                                                                                                                                                                       | Where it runs                                                        | Catches                                                                                                                   |
| ----- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| L0    | The compiler, linter and graph rules                               | `tsc`, ESLint (strict type-checked, plus the PyBot functional rules), `depcruise`, `knip`, `scripts/guards` (scope guard and quality ratchet), Peggy freshness check, `COMMANDS satisfies Record<GameAction['type'], ...>` | `npm run check:fast`, CI                                             | Type errors, layer violations, dead code, wrong branch scope, a new action with no registry entry, stale generated parser |
| L1    | Hand-written expected values                                       | Vitest (node project)                                                                                                                                                                                                      | Every PR, CI "Engine & Fuzz Tests"                                   | Logic slips in one function                                                                                               |
| L2    | **Real CPython 3.12** (output committed once, never model-written) | `scripts/pybot/golden.py`, Vitest                                                                                                                                                                                          | Every PR                                                             | Semantic differences from Python (division, rounding, printing, errors)                                                   |
| L3    | A stated invariant                                                 | fast-check (already a dependency)                                                                                                                                                                                          | Every PR (fixed run count), local deep runs                          | Whole classes of bugs: rollback not exact, nondeterminism, fog leaks                                                      |
| L4    | **Real CPython 3.12**, on programs nobody wrote                    | Random program generator + `python3.12`                                                                                                                                                                                    | Local deep runs; CI replays every minimised failure as a golden case | Unknown unknowns in the language                                                                                          |
| L5    | An exact expected fault (kind, line, column) per hostile program   | Vitest over a committed corpus                                                                                                                                                                                             | Every PR                                                             | Sandbox escapes, budget gaps, parser bombs                                                                                |
| L6    | "Does any test fail when I change the code?"                       | Stryker (`stryker.config.mjs`)                                                                                                                                                                                             | CI only, weekly full run and PR run (advisory)                       | Tests that pass but assert nothing                                                                                        |
| L7    | UI expectations by role and text                                   | Vitest jsdom + Testing Library                                                                                                                                                                                             | Every PR                                                             | Panel wiring, keyboard handling, labelled truth pane                                                                      |
| L8    | The real reducer and universe                                      | Vitest with the real `createGameReducer`                                                                                                                                                                                   | Every PR                                                             | Command legality, rollback, safe-idle, fingerprints, offline wake                                                         |
| L9    | The game itself: did the bot win?                                  | Headless runner, like `endgameSimulation.test.ts`                                                                                                                                                                          | Every PR (time budgeted)                                             | The whole stack failing to play the game                                                                                  |
| L10   | A real browser                                                     | Playwright, desktop Chromium                                                                                                                                                                                               | CI job for PyBot and engine changes                                  | The IDE does not load, edit, persist or deploy correctly                                                                  |

Existing layers are reused. Vitest already picks up `src/**/*.test.{ts,tsx}`, so every PyBot test runs in
the existing CI jobs on every PR. Only L6 (glob), L10 (a config and a CI job) and the Python golden step need
new infrastructure ([PLAN.md](PLAN.md#phase-0c-scope-guard-and-lint-rules), story S0c-4).

## Why each oracle is trustworthy

| Claim to prove                        | Oracle that does not depend on a model's opinion                                                           |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| "PyBot computes what Python computes" | CPython 3.12 output, generated by a script, committed; plus random programs checked live against CPython   |
| "`random` gives CPython's numbers"    | Hundreds of seeds' worth of CPython output for each call                                                   |
| "A fault leaves no trace"             | Property: for any program and state, a faulting run leaves the state and memory deep-equal to before       |
| "A script cannot see hidden data"     | Property: scrambling every hidden field of the state does not change the script's projection or its output |
| "The reducer cannot be cheated"       | Property over every action type with hostile payloads: credits, cargo and time obey conservation rules     |
| "The same inputs give the same game"  | Determinism test: two runs from one save and one action log hash to the same final state                   |
| "The tests themselves are strong"     | Mutation score, and the sabotage check below                                                               |
| "The mobile game was not touched"     | Scope guard, bundle proof, and the unchanged existing suites                                               |
| "The IDE works"                       | Playwright journeys against the production build                                                           |

## Rules for every test

1. **Deterministic.** No `Date`, `Math.random`, network or real timers. fast-check prints its seed on failure
   and the seed goes into the bug report.
2. **No `skip`, `only`, `todo`** (ESLint `vitest/no-focused-tests`, `no-disabled-tests`). A flaky test is a
   bug, fixed or deleted with a reason; it is never retried into green.
3. **Test behaviour, not wiring.** Do not mock the reducer or the VM in integration tests. Use the real ones.
4. **Failing test first** for every bug fix and for every oracle-backed feature: write the test, watch it
   fail for the right reason, then fix.
5. **Corpora are append-only.** A found bug adds a case. Removing one needs an entry in the corpus manifest
   with a reason, and a unit test fails if a case disappears without one.
6. **No pixel snapshots** (repository rule). UI is asserted by roles, text and geometry.
7. **Diff coverage stays at 85 percent** (repository gate) and `src/pybot/**` gets a stricter per-glob floor:
   95 percent lines for `src/pybot/vm/**` and the grammar glue, 90 percent elsewhere [Proposed, PB-085].

### The sabotage check (the local stand-in for Stryker)

Repository rule: mutation runs are CI-only. Before a story is called done, the agent therefore proves its
own tests are strong by hand, once per test file, without running Stryker:

1. Pick two or three lines the story added (a comparison, an off-by-one, a branch).
2. Change each in the code (flip `<` to `<=`, drop a check, return early).
3. Run only that test file and confirm it **fails**.
4. Revert, and confirm it passes.

Write the result in the PR description as "sabotage: <file>:<line> flipped, <test> failed". A test file that
survives sabotage is rewritten. The weekly Stryker report then double-checks at scale.

## Test charters (how model-written tests stay honest)

Every story prompt carries a **test charter** written by the stronger model, before any code: a list of
behaviours, invariants, hostile cases and the oracle for each. A cheaper model may then write the many test
bodies from the charter. A charter looks like this (from story S4-1, fingerprint):

```text
Behaviours: a change in phase, whole energy, whole credits, cargo, route, scans changes the fingerprint.
Non-behaviours: elapsedSeconds, fractional energy, hop.remainingSeconds, viewport do NOT change it.
Property: fingerprint(s) === fingerprint(clone(s)); order of keys in cargo does not matter.
Hostile: NaN energy, negative credits, cargo with an unknown symbol, a 10,000-entry cargo.
Oracle: equality of two independently computed fingerprints; mutation of every included field flips it.
```

A test is accepted only if a charter line justifies it and the sabotage check shows it can fail.

## Feature to test matrix

The contract of PB-083: when a feature is added, **its row must exist before the story is done**, and the
row's layers must all be green in CI. `●` required, `○` where useful, `-` not applicable.

| Feature                                                           | L1  | L2  | L3  | L4  | L5  | L6  | L7  | L8  | L9  | L10 | Notes                                                                                                                                     |
| ----------------------------------------------------------------- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Reducer hardening (each fixed action)                             | ●   | -   | ●   | -   | -   | ●   | -   | ●   | ○   | -   | UI-payload equivalence table plus hostile-payload suite                                                                                   |
| Command registry and parity                                       | ●   | -   | ●   | -   | -   | ●   | -   | ●   | -   | -   | Compile-time `satisfies`; parity test against `INTENT_LEDGER`                                                                             |
| Scope guard                                                       | ●   | -   | ●   | -   | -   | ○   | -   | -   | -   | -   | Table of branch kinds x path sets; git fixtures                                                                                           |
| Quality ratchet and lint rules                                    | ●   | -   | ●   | -   | -   | ○   | -   | -   | -   | -   | RuleTester fixtures for every rule; ratchet table (aliases, ref callbacks, missing reason); canary fixture                                |
| Import boundaries and bundle proof                                | ●   | -   | -   | -   | -   | -   | -   | -   | -   | ●   | ESLint rule tests; build then scan `dist/`                                                                                                |
| Indentation pre-pass and grammar                                  | ●   | ●   | ●   | ●   | ●   | ●   | -   | -   | -   | -   | AST compared with CPython's `ast` module on the accepted subset                                                                           |
| Check (allowlist, scopes, imports)                                | ●   | ●   | ●   | ○   | ●   | ●   | -   | -   | -   | ●   | One test per unsupported construct and per message                                                                                        |
| Numbers, operators, truthiness                                    | ●   | ●   | ●   | ●   | ●   | ●   | -   | -   | -   | -   | Division, modulo, rounding, overflow, comparisons                                                                                         |
| Strings, lists, tuples, dicts, methods                            | ●   | ●   | ●   | ●   | ●   | ●   | -   | -   | -   | -   | Every method, every error type                                                                                                            |
| Collections, copying and the aliasing rule                        | ●   | ●   | ●   | ●   | ●   | ●   | -   | -   | -   | -   | Fuzzer generates aliasing programs; every accepted program matches CPython, every rejected one has a message                              |
| Syntax forms: chained comparison, `1_000`, and the rejected forms | ●   | ●   | ●   | ●   | ●   | ●   | -   | -   | -   | -   | AST equals CPython's on accepted forms; `0xFF`, `0b1` and triple quotes get the named message [PB-137]                                    |
| Imports and the `pybot` module                                    | ●   | ●   | ●   | -   | -   | ●   | -   | ●   | -   | -   | The CPython runner provides a `pybot` stub with the same helper source; a helper used without its import names the import to add [PB-144] |
| Builtins                                                          | ●   | ●   | ●   | ●   | ●   | ●   | -   | -   | -   | -   |                                                                                                                                           |
| Float printing (`str`, `print`)                                   | ●   | ●   | ●   | ●   | -   | ●   | -   | -   | -   | -   | Hundreds of values incl. exponent thresholds                                                                                              |
| `random` (MT19937)                                                | ●   | ●   | ●   | ○   | -   | ●   | -   | ●   | -   | -   | Exact sequences from CPython; save/restore of state                                                                                       |
| `math`                                                            | ●   | ●   | ●   | ●   | ●   | ●   | -   | -   | -   | -   |                                                                                                                                           |
| Budgets and size caps                                             | ●   | -   | ●   | -   | ●   | ●   | -   | ●   | -   | -   | Monotonic counters; hostile corpus                                                                                                        |
| Memory (JSON-only, 64 KB, rollback)                               | ●   | -   | ●   | -   | ●   | ●   | -   | ●   | -   | ●   | Round-trip property                                                                                                                       |
| Projection and fog                                                | ●   | -   | ●   | -   | ●   | ●   | -   | ●   | -   | ●   | Scramble-hidden-state property; byte-identical errors                                                                                     |
| Command planning (each verb)                                      | ●   | -   | ●   | -   | ●   | ●   | -   | ●   | ●   | -   | One scenario per verb; wrong-phase and wrong-args cases                                                                                   |
| Native queries                                                    | ●   | -   | ●   | -   | -   | ●   | -   | ●   | -   | -   | Compared with an independent slow implementation                                                                                          |
| Prelude helpers                                                   | ●   | ●   | ○   | -   | -   | ○   | -   | ●   | ●   | ●   | They are PyBot programs, so they also run through L2 and L9                                                                               |
| Fingerprint and triggers                                          | ●   | -   | ●   | -   | -   | ●   | -   | ●   | -   | -   | Included and excluded fields; heartbeat; one run per instant                                                                              |
| Runner step, fault, rollback, safe idle                           | ●   | -   | ●   | -   | ●   | ●   | -   | ●   | ●   | -   | Per-phase safe-idle table as a test table                                                                                                 |
| Arbitration (AutoBot, captain override)                           | ●   | -   | ○   | -   | -   | ●   | -   | ●   | -   | -   |                                                                                                                                           |
| Offline wake                                                      | ●   | -   | ○   | -   | -   | ●   | -   | ●   | -   | -   | Uses the existing offline resolver in tests                                                                                               |
| Reference script acceptance                                       | -   | -   | -   | -   | -   | -   | -   | -   | ●   | -   | N fixed seeds; wins; no faults; deterministic result hash                                                                                 |
| IDE editor, Check panel                                           | ○   | -   | -   | -   | -   | ○   | ●   | -   | -   | ●   | Tab inserts four spaces; error list; keyboard only                                                                                        |
| IDE Trial run and Step                                            | ○   | -   | -   | -   | -   | ○   | ●   | ●   | -   | ●   |                                                                                                                                           |
| IDE library, import, export, fork                                 | ●   | -   | ●   | -   | -   | ○   | ●   | -   | -   | ●   | IndexedDB via `fake-indexeddb` in unit tests, real IndexedDB in UAT                                                                       |
| IDE state viewer and truth pane                                   | -   | -   | -   | -   | -   | -   | ●   | -   | -   | ●   | Pane label "scripts cannot see this" is asserted                                                                                          |
| IDE deploy path                                                   | -   | -   | -   | -   | -   | -   | -   | -   | -   | ●   | Built `dist/` served under the real base; service worker cannot hijack the IDE URL                                                        |
| Phase 8 state slice and save migration                            | ●   | -   | ●   | -   | -   | ●   | -   | ●   | -   | ●   | Old saves load unchanged; round trip; fuzzed saves                                                                                        |
| Phase 8 driver, Comms sub-tab, pill                               | ○   | -   | -   | -   | -   | ○   | ●   | ●   | -   | ●   | iPhone and desktop profiles; flag-off proves nothing renders                                                                              |
| StarBot PyBot commands                                            | ●   | -   | ●   | -   | -   | ●   | -   | ●   | -   | -   | `commandReference.test.ts` generates `docs/starbot/COMMANDS.md`                                                                           |
| Ladder step (each)                                                | ●   | ●   | ●   | ●   | ●   | ●   | -   | -   | -   | -   | A step is done only when its golden, adversarial and matrix rows exist                                                                    |

## Reducer hostile-payload suite

Story S0a-4 builds this once and it guards every future action. For **each** `GameAction` type, in **each**
`GamePhase`, fast-check generates payloads that are negative, zero, `NaN`, infinite, huge, the wrong type,
missing fields or unknown ids, and asserts the invariants after `reduce`:

- credits never increase except through a quoted trade, a contract, a loan or a documented reward;
- cargo of every symbol is never negative and never increases except by mining a real cycle or a trade;
- `elapsedSeconds` increases only through `TICK` and `TIME_SKIP_CLICK`, and never by more than the bound;
- energy never exceeds `maxEnergy` and never drops below zero;
- an action that is illegal in the phase returns the same state object, and a rejected payload does too;
- the state always passes the existing invariant checker in `src/test`.

A second table test replays the payloads the UI really sends, so a fix cannot change legitimate play.

## Differential fuzzer (L4)

`npm run pybot:fuzz:diff -- --count 5000 --seed 7` generates random valid programs from the v1 grammar
(bounded depth, only allowlisted constructs, ints below 2^40 so overflow is not the point, floats from a
small pool), runs each in `python3.12` and in PyBot, and compares the result (return value, printed output,
exception type, line). On a mismatch it **minimises** the program, writes it to the golden corpus as a failing
case and exits non-zero. It needs Python 3.12 on the machine, so it is a local and weekly tool; CI replays
the minimised cases only, so CI never depends on Python for correctness. The committed golden files carry a hash of their source programs; `npm run pybot:golden -- --check` recomputes it without Python and fails on a stale corpus [Owner, PB-148].

`-- --shapes aliasing` swaps in a second generator (`scripts/pybot/fuzz/aliasing.mjs`) that deliberately builds programs that share,
pass, store, change, nest and return lists and dicts (the aliasing rule, PB-126). Any program PyBot accepts must match CPython (a
difference is a `mismatch`), and any it rejects must carry an `alias.*` message. A script that only the aliasing rule refuses is
not a failure: the target runs the VM anyway, and the tally says `aliasing` when the VM would have been wrong and `spared` when it
would still match, so the cost of the rule is measured, not guessed. The general generator never binds a bare collection name.

The fuzzer is also how a ladder step earns trust: a new construct enters the generator in the same PR that
adds it to the language.

## Browser UAT for the IDE (L10)

A dedicated `playwright.pybot-ide.config.ts` and `tests/pybot/ide/*.spec.ts`, desktop Chromium only, served from the
production build of the IDE under its real base path. About a dozen journeys, each independent and seeded
through a helper (like `seedGameRun`):

| Journey                              | Asserts                                                                                                                                                            |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| First load                           | The page title, an empty editor, the starter template button, no console errors                                                                                    |
| Type, Check fails, fix, Check passes | A syntax error shows a squiggle and a Problems row with the right line; fixing it clears both                                                                      |
| Unsupported construct                | A lambda shows the "not supported yet" message with a link to the ladder                                                                                           |
| Indentation behaviour                | Tab inserts four spaces, Enter keeps the indent, pasted tabs become spaces                                                                                         |
| Trial run                            | Shows the returned command, the planned action, instructions used, and memory after                                                                                |
| Step ten times                       | The game clock advances, the "What the script sees" pane changes, "Engine truth" shows more than the projection                                                    |
| Fault display                        | A division by zero shows line, column, stack, a Copy dump button, and the script halts                                                                             |
| Library persistence                  | Create, rename, reload the page, script and its last memory are still there                                                                                        |
| Import and export                    | Export downloads a file; importing it into a new library gives the same text                                                                                       |
| Fork from a save file                | Importing a saved game starts the viewer at that game's state                                                                                                      |
| Truth pane label                     | The text "scripts cannot see this" is present and the pane is read-only                                                                                            |
| Accessibility                        | An axe scan of the main states reports no serious violations; every control has a role and a name                                                                  |
| Deployed path (separate spec)        | Serving the combined `dist/` under `/space-exploration-pwa/`: open the game, let the service worker install, then open `/pybot-ide/` and see the IDE, not the game |

Selectors use roles and text (as the existing e2e suite does). Failures upload traces (`trace: 'on-first-retry'`).

## CI wiring

| Step                                                         | Command                                                                      | Required check?                                                | Added by    |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------- | -------------------------------------------------------------- | ----------- |
| Static                                                       | `npm run check:fast`                                                         | Yes (existing)                                                 | existing    |
| Unit, property, golden, adversarial, integration, acceptance | `npx vitest run` (the existing node and jsdom projects)                      | Yes (existing "Engine & Fuzz Tests", "UI Component Tests")     | existing    |
| Diff coverage                                                | `npm run diff-coverage`                                                      | Yes (existing)                                                 | existing    |
| Scope guard                                                  | part of `scripts/guards/run.mjs`                                             | Yes (existing guards step)                                     | S0c-1       |
| Quality ratchet                                              | part of `scripts/guards/run.mjs` (`pybotRatchet.mjs`)                        | Yes                                                            | S0c-5       |
| Bundle proof                                                 | `node scripts/guards/pybotBundleProof.mjs` after `npm run build`             | Yes                                                            | S0c-1       |
| Parser freshness                                             | `npm run pybot:sync -- --check`                                              | Yes                                                            | S1-3        |
| IDE browser UAT                                              | `npx playwright test -c playwright.pybot-ide.config.ts`                      | Yes, path gated                                                | S0c-4, S6-6 |
| Mutation                                                     | existing `mutation.yml` and `mutation-weekly.yml` now include `src/pybot/**` | **No, advisory** (repository rule)                             | S0c-4       |
| API contract (rules R1 to R5)                                | `python scripts/pybot/api_contract.py`                                       | Yes once S7-4 adds the job; required only if the owner says so | S3-5        |
| API manifest freshness                                       | `node scripts/pybot/buildApiManifest.mjs --check`                            | Same job as the contract                                       | S3-5        |
| API docs strict build                                        | `mkdocs build --strict -f mkdocs.pybot.yml`                                  | Same job as the contract                                       | S7-4        |
| Deep fuzz (local)                                            | `npm run pybot:fuzz:diff`                                                    | No                                                             | S2-7        |

The IDE UAT job runs when files under `src/pybot`, `src/pybot-ide`, `pybot-ide`, `src/engine`, `src/game` or
`src/playkit` change, because a reducer change can break the IDE.

## Regression policy

1. **Everything runs always.** Because PyBot tests live under `src/`, the whole PyBot suite runs on every PR,
   including engine PRs. A green PyBot suite on an engine PR is the proof that the engine change did not
   break scripts.
2. **When an engine change must break PyBot**, the scope guard stops either PR from fixing the other, so the
   change goes in two steps (PB-099): a `pybot/` PR makes PyBot accept both old and new shapes, then the
   engine PR lands, then a later `pybot/` PR drops the old shape.
3. **Contract tests** pin the surfaces PyBot depends on: registry entries, the `Observation` shape, the
   action names it plans, and the intent ledger parity. A contract failure names which side moved.
4. **Ladder steps are additive.** Old goldens never change; a changed golden is a language change and needs a
   `languageVersion` bump.
5. **Weekly deep run** (`mutation-weekly.yml` plus a scheduled deep fuzz in a later workflow): the report is
   the work queue for the next story, not a gate.

## What automation cannot cover (stated plainly)

- **A real phone.** Keyboard and viewport bugs on iOS only reproduce on a real device (project memory:
  iPhone 15, iOS 27.2). Phase 8 therefore ships behind a flag that is off, WebKit iPhone-profile Playwright
  tests cover what a simulator can, and gate G3 is the owner's one deliberate device check. If the owner would
  rather spend nothing there, the flag simply stays off and the game is unaffected.
- **Quality of the test programs.** Goldens are only as wide as the programs chosen. L4 fuzzing and the weekly
  mutation report exist to find the gaps, and every gap found becomes a permanent case.
- **Mutation testing is advisory** by repository rule, so a low score is a work item, not a blocked merge.
- **Fun and balance.** The reference script proves the game can be won by a script; it does not prove the
  script feature is enjoyable. That is a product call, not a test.
