# PyBot implementation plan

A phased, resumable plan. Each **story** is sized to finish in one focused session, names the **model and
effort level** to use, and says which automated tests prove it ([TESTING.md](TESTING.md)). Decision ids are in
[DECISIONS.md](DECISIONS.md); the mobile game is never touched before gate G2 ([README.md](README.md)).

```mermaid
flowchart LR
  P0a["0a Reducer hardening"] --> P0b["0b Registry"]
  P0b --> P0c["0c Guard + lint + test infra"]
  P0c --> P1["1 Grammar, Check"]
  P1 --> P2["2 VM"]
  P2 --> P3["3 Host"]
  P3 --> P4["4 Runner"]
  P4 --> P5["5 Reference script"]
  P5 --> G1{{"G1"}}
  G1 --> P6["6 IDE"]
  P6 --> P7["7 Deploy"]
  P7 --> G2{{"G2"}}
  G2 --> P8["8 Mobile integration"]
  P8 --> G3{{"G3"}}
  G3 --> P9["9 Programmable entities (future)"]
```

## How to use this plan

1. Take the first story in the status table whose dependencies are done. One story per session; start the
   session fresh (the story card below is self-contained, so no earlier chat is needed).
2. Set the model and effort named in the story's row **before** starting (`/model`, then `/effort`).
3. Work test-first where the story says so, iterate with only `npx tsc --noEmit` and the touched test files
   (repository Verification Budget), run the **sabotage check** on new test files, then run
   `npm run verify` once ([TESTING.md](TESTING.md#the-sabotage-check-the-local-stand-in-for-stryker)).
4. Open a Draft PR on the branch kind in the story's row, with `pr-audit-handoff` run once.
5. Update the status table in this file in the same PR so the next session can resume.

### The story card (the prompt every story follows)

```text
STORY <id>: <title>             BRANCH: <prefix>/<slug>            MODEL: <model>, effort <level>
Read first: CLAUDE.md, docs/pybot/{README,DECISIONS,<files named in the story>}.md. Nothing else is needed.
Preconditions: <stories and gates that must be done>
Scope (may change): <paths>        Out of scope (must not change): <paths, by branch kind>
Do: <numbered steps>
Test charter: <behaviours, invariants, hostile cases, oracle for each>   <- written by the stronger model
Done when: tests listed in the TESTING matrix row are green; sabotage results written in the PR; npm run verify is green.
Stop and report if: <guard or lint blocks you; an owner question appears; two fix attempts fail at the same gate>.
```

## Model and effort guide

You asked which model and thinking level each story needs on the $20 Pro plan, and whether "Haiku for tests,
Opus for the first push" is right. Short answer: **half right.** The rule that gets the most out of a small
allowance is below, then the table and the corrections.

### Relative cost

Anthropic's list prices per million tokens (the Claude 5 family, cached in the `claude-api` reference on
2026-11-03):

| Model      | Input | Output | Relative to Sonnet 5.5   |
| ---------- | ----- | ------ | ------------------------ |
| Haiku 5.5  | $0.10 | $0.50  | 0.05 times (20x cheaper) |
| Sonnet 5.5 | $2    | $10    | 1 time                   |
| Opus 5.5   | $4    | $20    | 2 times                  |
| Fable 5.2  | $8    | $40    | 4 times                  |

Two honest caveats. First, the Pro plan is a usage allowance, not a per-token bill, and this repository has
no document that says how fast each model drains it. Treat the ratios as a **proxy** and measure the first
two stories with Claude Code's usage view (OQ-24). Second, **effort multiplies cost**: thinking tokens are
billed as output, so `high` on a hard task can cost several times `low`. Effort is a cost lever as big as the
model choice.

### The rule

> **Spend the expensive model where no machine can tell you the answer is wrong. Spend the cheap model where
> a machine can.**

Where an oracle exists (CPython goldens, the compiler, a property test, the scope-guard table, the existing
reducer suites), a cheaper model that loops until the oracle is green is the best value, because the oracle
catches its mistakes for free. Where none exists (reducer semantics, a state machine's invariants, save
migrations, what a test should check), pay for the stronger model once and get it right.

### Corrections to the starting assumption

| Your assumption                                | Verdict          | Why, and what to do instead                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ---------------------------------------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Haiku for test authoring                       | **Mostly right** | Haiku is excellent for the bulk: writing hundreds of table rows, golden-corpus programs (CPython produces the answers, not the model), one scenario per verb, Playwright flows from a journey table. It is the wrong choice for deciding **what** to test. With no human QA, a missing or weak test is the costliest failure. So a stronger model writes the **test charter** (cases, invariants, hostile inputs, oracle), Haiku writes the bodies, and the sabotage check plus mutation score verify strength. |
| Opus for the initial push, as much as possible | **Change it**    | Opus is 2x Sonnet per token and at high effort uses more tokens, so "as much as possible" burns the allowance fast. The design is already paid for (this folder). Use Opus for **five** stories only (S0a-1, S2-1, S2-8, S4-2, S8-1): high blast radius and no automatic oracle. Everything else is Sonnet or Haiku.                                                                                                                                                                                            |
| (not asked) Fable 5.2                          | **Never**        | 4x Sonnet. Not worth it for any story here.                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| (not asked) `xhigh` and `max` effort           | **Avoid**        | Claude Code may default to `xhigh`. Set `/effort` explicitly. The plan uses `low`, `medium` and `high` only.                                                                                                                                                                                                                                                                                                                                                                                                    |

If Opus is not available to your plan in Claude Code, run those five stories on Sonnet at `high` and add a
second pass with `/code-review high` on the diff.

### Effort levels used here

| Effort   | Use for                                                                                        |
| -------- | ---------------------------------------------------------------------------------------------- |
| `low`    | Mechanical edits with an oracle: renames, doc paragraphs, generated files, formatting fixes    |
| `medium` | The default: implementing against a clear spec, writing tests from a charter                   |
| `high`   | Judgment-heavy work: security-sensitive code, state machines, scope analysis, writing charters |

### Habits that save the most

1. **One story per fresh session.** Context is re-read on every step, so a long session costs more than two
   short ones. The story card and the status table make a clean restart free.
2. **Quote, do not paste.** Link a doc section; never paste whole docs, logs or diffs into chat. Read
   `artifacts/verify/<gate>.log` with grep for the failing lines.
3. **Escalate once, then stop.** If a cheap model is still red at the same gate after two fix attempts, switch
   up one model for that gate only, then drop back. Do not loop.
4. **No subagents or delegates** unless a story asks (project memory: cap delegates at 2, prefer in-context
   work). Each starts cold and re-derives context.
5. **Do not run `npm run verify` repeatedly.** Once per PR plus one re-run after a batch of fixes
   (repository rule).
6. **Spread Opus stories** across different days instead of running them back to back.
7. **Record the cost.** Each status row has a column for what the story actually took; adjust this table after
   the first two stories (OQ-24).

## Definition of done for every story

A story is done only when **all** of these are true (this is PB-083, the no-manual-QA rule):

- [ ] Its row in the [feature matrix](TESTING.md#feature-to-test-matrix) exists, and every `●` layer for that
      feature has tests that pass in CI.
- [ ] A test charter existed **before** the code, and each new test cites a charter line.
- [ ] The sabotage check is recorded for each new test file in the PR description.
- [ ] Every earlier test still passes (nothing was deleted, skipped or loosened to make room).
- [ ] If the story fixes a bug, a test that failed before the fix is included.
- [ ] If the story adds an oracle-backed behaviour, its golden or fuzz cases were committed first.
- [ ] `npm run verify` is green and diff coverage is at least 85 percent.
- [ ] The PR is on the right branch kind and the scope guard passes (once it exists).
- [ ] The quality guard passes: no effects, no hook off the allowlist, budgets met, no new baseline entry unless the owner approved it first ([QUALITY.md](QUALITY.md)).
- [ ] The status table below is updated.

## Gates

Gates are owner decisions recorded in [GATES.md](GATES.md). The scope guard reads the **base branch's** copy,
so a PR cannot approve its own gate.

| Gate | When                     | Evidence the owner reviews                                                                                                                                                                            | Unlocks                                 |
| ---- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| G1   | After Phase 5            | Acceptance test green on all fixed seeds; weekly mutation report for `src/pybot`; corpus sizes; open questions closed                                                                                 | Phase 6 publish and `pybot-deploy/` PRs |
| G2   | After Phase 7            | IDE reachable at its Pages URL (automated smoke green), and the API docs reachable at `/pybot-docs/` (S7-4); game bundle byte-identical per the bundle proof; the `pwaManifest.ts` one-liner reviewed | `pybot-integration/` branches (Phase 8) |
| G3   | After Phase 8 (flag off) | Flag-off proof; iPhone-profile Playwright green; optional owner check on the real iPhone                                                                                                              | Enabling the flag in a tiny PR          |

## Phase 0a: reducer hardening

**Branch kind:** `fix/` (ordinary engine bug fixes, independent of PyBot, landed now) [Owner, PB-010].
**Why first:** the reducer must not trust client-computed actions ([SAFETY.md](SAFETY.md#phase-0-reducer-audit)).
**Rule for all four:** the game must behave exactly as before for the UI. Each fix ships a table test of the
payloads the UI really sends.

| ID    | Story                                                                                                                                 | Build model, effort | Tests model, effort                                  | Review                                | Size |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | ---------------------------------------------------- | ------------------------------------- | ---- |
| S0a-1 | As the engine, I derive the first warp leg and the spaceport flags myself and bound the `TICK` delta, so a payload cannot cheat       | **Opus 5.5, high**  | Sonnet 5.5, medium (charter by Opus)                 | Sonnet 5.5, high, `/code-review high` | M    |
| S0a-2 | As the engine, I derive the pirate toll and make `ADVANCE_MINING` unreachable from outside, so cargo cannot be minted or duplicated   | Sonnet 5.5, high    | Haiku 5.5, medium                                    | none beyond CI                        | M    |
| S0a-3 | As the engine, I register `DEBUG_*` handlers only in developer mode, so production cannot set credits or energy                       | Sonnet 5.5, medium  | Haiku 5.5, medium                                    | none beyond CI                        | S    |
| S0a-4 | As a maintainer, I have a hostile-payload property suite over every action and phase, so future actions cannot reintroduce these bugs | Sonnet 5.5, high    | Haiku 5.5, medium (UI-payload table from call sites) | Sonnet 5.5, medium                    | M    |

- **S0a-1 charter:** warp with payload cost 0, 0.0001, NaN, negative, larger than energy all leave state unchanged
  or use the engine's own value; a docking payload that disagrees with the universe is rejected; a `TICK`
  of 1e12 seconds is bounded (the bound must still allow a backgrounded tab and the offline resolver, which
  does not use `TICK`; confirm in the code before choosing the bound, and ask the owner if two bounds are
  defensible). Oracle: the hostile suite (S0a-4) plus the UI-payload equivalence table.
- **S0a-2 charter:** `stolenCargo = {}` still charges the toll; a negative quantity never adds cargo; direct
  `ADVANCE_MINING` from outside the tick path is a no-op; the real mining cycle still produces cargo (existing
  `mining.test.ts` and fuzz stay green).
- **S0a-3 charter:** the developer panel e2e (`tests/e2e/game-tab-developer-panel.spec.ts`) still passes with
  developer mode on; with it off, `DEBUG_SET_CREDITS` leaves state identical. Check how the composition root
  and `featureFlags` expose developer mode before choosing the switch.
- **S0a-4 charter:** the invariants listed under "Reducer hostile-payload suite" in TESTING.md.
- **Stop and report if** a fix would change a payload the UI sends (that is a UI change, outside this phase).

## Phase 0b: command registry

**Branch kind:** `feat/`. **Depends on:** nothing (can follow 0a in parallel). [Owner, PB-012, staged]

| ID    | Story                                                                                                                              | Build model, effort | Tests model, effort | Review             | Size |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------- | ------------------- | ------------------ | ---- |
| S0b-1 | As a maintainer, I have one typed `COMMANDS` constant that says who may call each action and its Python binding, so nothing drifts | Sonnet 5.5, medium  | Haiku 5.5, medium   | Sonnet 5.5, medium | M    |
| S0b-2 | As a maintainer, a parity test fails if the registry and `INTENT_LEDGER` disagree, or an action has no entry                       | Haiku 5.5, medium   | (is the test)       | Sonnet 5.5, low    | S    |

- `src/engine/commands.ts` exports `COMMANDS ... as const satisfies Record<GameAction['type'], CommandSpec>`.
  Entries carry `callers` (`ui`, `starbot`, `autobot`), `risk`, `args`, and an **optional** `pybot` field on its
  own line holding the Python name. **Default deny:** an engine PR that adds an action leaves `pybot` out, so
  PyBot cannot call it until a `pybot/` PR adds the line (PB-100). This also keeps the scope guard workable.
- Metadata first, legality and planning stay in the playkit ledger (staged, [Owner]). No behaviour change.
- **Charter:** every key of `GameAction['type']` has an entry (compile-time and runtime); every action the ledger
  marks `internal` has no `pybot` field except `MINIGAME_ACKNOWLEDGE_RESULT` (OQ-10); every ledger intent maps to
  exactly one registry entry; a table lists the excluded set from [API.md](API.md#never-exposed).

## Phase 0c: scope guard and lint rules

Three branch kinds, because the files are protected ([CLAUDE.md](https://github.com/JeffBuda/space-exploration-pwa/blob/main/CLAUDE.md) "Protected Guardrail Files").
**Depends on:** 0b merged (so the registry exists to guard). **Owner approval needed** for guardrail edits.

| ID     | Story                                                                                                                                                                                                          | Branch    | Build model, effort | Tests model, effort | Review             | Size |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ------------------- | ------------------- | ------------------ | ---- |
| S0c-1  | As a maintainer, `pybotScopeGuard.mjs` fails a PR that mixes PyBot and non-PyBot paths, and a bundle-proof check fails if the PWA mentions PyBot                                                               | `guards/` | Sonnet 5.5, high    | Haiku 5.5, medium   | Sonnet 5.5, medium | M    |
| S0c-2  | As a maintainer, ESLint (with `eslint-plugin-functional`) and dependency-cruiser enforce the import rules, the hook allowlist, the functional rules and the 40/8/3 budgets for `src/pybot` and `src/pybot-ide` | `lint/`   | Sonnet 5.5, high    | Haiku 5.5, medium   | Sonnet 5.5, medium | L    |
| S0c-3  | As an agent, CLAUDE.md and AGENTS.md describe the PyBot program, branch kinds and scope                                                                                                                        | `docs/`   | Haiku 5.5, low      | (docs only)         | Sonnet 5.5, low    | S    |
| S0c-4a | As a maintainer, CI runs the IDE Playwright job and the mutation workflows include `src/pybot/**` (workflow files)                                                                                             | `guards/` | Sonnet 5.5, medium  | (CI itself)         | Sonnet 5.5, low    | S    |
| S0c-4b | As a maintainer, `stryker.config.mjs`, `scripts/mutation-targets.mjs` and per-glob coverage floors cover `src/pybot/**`                                                                                        | `pybot/`  | Sonnet 5.5, medium  | Haiku 5.5, low      | none               | S    |
| S0c-5  | As the owner, `pybotRatchet.mjs` counts effects, imperative mounts, other hooks, throws and mutation by AST against a zero baseline, so I approve every exception                                              | `guards/` | Sonnet 5.5, high    | Haiku 5.5, medium   | Sonnet 5.5, medium | M    |

- **S0c-1 spec:** implement exactly the algorithm in [SAFETY.md](SAFETY.md#scope-guard); read the base branch's
  `GATES.md` with `git show <base>:docs/pybot/GATES.md`; wire into `scripts/guards/run.mjs`; add
  `scripts/guards/pybotBundleProof.mjs`. **Charter:** a table of branch kind x path set x expected verdict (at
  least 40 rows: each kind with allowed paths, each forbidden path, renames across territory, shared-file
  diffs with and without `pybot`, dependency allowlist, gate pending vs approved, base-branch copy used); git
  fixtures created in temp repos. Oracle: the table.
- **S0c-2 spec:** the import rules and the no-`Date`/`Math.random`/timers rule from SAFETY.md, and everything in
  [QUALITY.md](QUALITY.md): the hook allowlist for `src/pybot-ide`, `eslint-plugin-functional` with the confined-file
  overrides, the 40/8/3 budgets, `switch-exhaustiveness-check`, the hard zeros (`as`, `!`, suppressions, loops outside
  `vm/`), and the exclusion of the generated parser. Install the plugin first and run it over a sample; if a rule
  blocks a genuine need, **stop and bring the owner the rule, the code and a proposed loosening** (OQ-27).
  **Charter:** for every rule a pair of fixture files that must fail and must pass, run with `RuleTester` (or the
  repository's pattern in `eslint-rules/`).
- **S0c-5 spec:** `scripts/guards/pybotRatchet.mjs`, wired into `scripts/guards/run.mjs`, plus
  `scripts/guards/pybot-ratchet-baseline.json` (all zero except the approved `vm/fault.ts` throw, the `vm/run.ts` catch
  and the `vm/meter.ts` mutation). Count by TypeScript AST as described in [QUALITY.md](QUALITY.md). **Charter:** a
  table of baseline x source snippet x verdict: `useEffect`, `React.useEffect`, an aliased import, an effect held in a
  variable, a ref callback, a hook off the allowlist, a second `throw`, a baseline entry with no reason, an approved
  file renamed, the head's baseline edited (must be ignored in favour of the base's); a canary fixture that must fail.
- **S0c-4a note:** workflow files cannot be run locally. Verify by the PR's own CI run and `actionlint` if
  available; do **not** deploy anything to verify.
- The design PR's own branch (`t3/pybot-design-spec`) predates the guard and is fine.

## Phase 1: grammar, AST and Check

**Branch kind:** `pybot/`. **Depends on:** 0c. Output: `src/pybot/{grammar,ast,check}/`, a Peggy grammar file,
the committed generated parser.

| ID   | Story                                                                                                                               | Build model, effort | Tests model, effort                           | Review             | Size |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------- | --------------------------------------------- | ------------------ | ---- |
| S1-1 | As a player, my Python source is parsed into a typed AST (indentation pre-pass plus Peggy), with limits against parser bombs        | Sonnet 5.5, high    | Haiku 5.5, medium (programs; ASTs by CPython) | Sonnet 5.5, medium | L    |
| S1-2 | As a player, Check tells me in plain English about any unsupported or wrong construct, with line and column, before I run           | Sonnet 5.5, high    | Haiku 5.5, medium                             | Sonnet 5.5, medium | L    |
| S1-3 | As a maintainer, `npm run pybot:sync` regenerates the parser and CI fails if the committed file is stale                            | Haiku 5.5, medium   | (is the test)                                 | Sonnet 5.5, low    | S    |
| S1-4 | As a maintainer, `scripts/pybot/golden.py` turns programs into committed CPython 3.12 expected output, with an append-only manifest | Sonnet 5.5, medium  | Haiku 5.5, medium (writes the programs)       | Sonnet 5.5, low    | M    |

- **S1-1 charter:** for every program in the corpus the PyBot AST equals CPython's `ast.parse` on the accepted
  subset (compared through a normaliser script run once to produce committed JSON); tabs rejected; nesting
  bombs (10,000 `(`) fail fast under a time and size limit; every "parse wide" construct yields a named node; chained comparison and `1_000` parse, and `0xFF`, `0b1`, `0o7` and triple quotes become named "not in v1" nodes (PB-137).
- **S1-2 charter:** one test per message in [LANGUAGE.md](LANGUAGE.md); scope analysis (local vs global, the
  `UnboundLocalError` case) compared with CPython's `symtable`; `main` must exist with no parameters; only
  the whitelisted imports (`math`, `random`, `pybot`); a helper used without its import names the import to add
  (PB-144); reserved host names cannot be assigned.
- Order: S1-4 first (the oracle), then S1-1, S1-2, S1-3. S1-1 to S1-3 landed first; see PB-157. Phase 2 waits for S0c-1 (OQ-30).

## Phase 2: the VM

**Branch kind:** `pybot/`. **Depends on:** Phase 1. The biggest phase. Output: `src/pybot/vm/`.

| ID   | Story                                                                                                                                           | Build model, effort                                               | Tests model, effort                                                  | Review             | Size |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------ | ---- |
| S2-1 | As a player, my statements and expressions run with values, frames, instruction metering and an error model, so simple programs work            | **Opus 5.5, high**                                                | Sonnet 5.5, medium (charter by Opus), Haiku 5.5, medium for goldens  | Sonnet 5.5, high   | L    |
| S2-2 | As a player, numbers behave exactly like Python's (checked ints, floats, `//`, `%`, `**`, `round`, parsing, float printing)                     | Sonnet 5.5, medium                                                | Haiku 5.5, medium                                                    | Sonnet 5.5, medium | L    |
| S2-3 | As a player, strings, lists, tuples, dicts and their methods and views behave like Python's                                                     | Sonnet 5.5, medium                                                | Haiku 5.5, medium                                                    | Sonnet 5.5, low    | L    |
| S2-4 | As a player, the builtins, `math` and the import whitelist work                                                                                 | Haiku 5.5, medium (escalate to Sonnet 5.5 after two red attempts) | Haiku 5.5, medium                                                    | Sonnet 5.5, low    | M    |
| S2-5 | As a player, `random` returns exactly CPython's numbers, with saved and restored state                                                          | Sonnet 5.5, medium                                                | Haiku 5.5, medium                                                    | Sonnet 5.5, low    | M    |
| S2-6 | As a player, runaway or hostile programs fault cleanly: budgets, size caps, memory rules, rollback, error line and stack                        | Sonnet 5.5, high                                                  | Sonnet 5.5, medium (adversarial charter), Haiku 5.5, medium (bodies) | Sonnet 5.5, medium | L    |
| S2-7 | As a maintainer, a differential fuzzer compares random programs with CPython and minimises every difference into the corpus                     | Sonnet 5.5, medium                                                | Haiku 5.5, medium                                                    | Sonnet 5.5, low    | M    |
| S2-8 | As a player, a program that could observe a shared list or dict is rejected with a clear message, and every program that passes matches CPython | **Opus 5.5, high**                                                | Sonnet 5.5, medium (aliasing fuzz generator), Haiku 5.5, medium      | Sonnet 5.5, high   | L    |

- **S2-1 (Opus) deliverable:** the value representation (the int-vs-float tag), the evaluator skeleton, the
  metering hook on every node, the exception hierarchy with CPython names, and a test charter for S2-2 to S2-6.
  Keep the file small and split by concern (ESLint budgets: 200 lines per function). Write the charter first and
  express it as `describe` and test names in the test files, not as comments (repository comment policy).
- **Oracle for S2-2 to S2-5:** the golden corpus (CPython) plus the differential fuzzer. Because the oracle
  is strong, Haiku may do the bulk of the tests; Sonnet implements.
- **S2-5 charter:** for 200 seeds, 1,000 draws of each call match CPython exactly; shuffle and sample match for
  sizes 0 to 50; a save/restore of state mid-sequence continues identically; a faulted run restores the state.
- **S2-6 charter:** every row of the adversarial corpus in SAFETY.md with its exact fault; counters are
  monotonic; a fault leaves no trace (property); `__proto__`-style keys are inert.

- **S2-8 (Opus) deliverable:** the aliasing rule of [LANGUAGE.md](LANGUAGE.md#collections-are-copied-on-update-owner-pb-125-pb-126),
  implemented in Check, the message text, and the proof: extend the differential fuzzer so it generates programs
  that share, pass, store, return and mutate collections, and show that no accepted program differs from CPython.
  If a sound rule cannot be reached cheaply, **stop and bring the owner the fallback** (no in-place changes in v1,
  PB-126). Depends on S2-1 to S2-3 and S2-7.
- **S2-8 result (L4, after S2-7 landed in #370):** `npm run pybot:fuzz:diff -- --shapes aliasing` generates programs
  that share (`y = x`), pass (`keep(x)`), store (`[x]`, `d[k] = x`), change (append, extend, `+=`, item store), nest
  (`xs[0].append`), loop and return lists and dicts. A script Check refuses only for the aliasing rule is not a failure:
  the target runs the VM anyway and the tally says `aliasing` when the VM would have been wrong and `spared` when it
  would still match. An accepted script that differs from CPython is a `mismatch`, as before. Seed 9, 10,000 programs:
  2,182 accepted and matching, 2,229 refused where the VM would differ, 5,589 refused though the VM matches (most
  fault the same way in both), **0 mismatches**; the general generator (seed 7, 5,000): 4,981 match, 19 spared, 0
  mismatches. 30 accepted aliasing programs are committed as `fuzz_aliasing_s8_000` onwards.
  The 19 spared are all `n += item` on a name that Check cannot prove is a number (cost 0.4%; the message gives
  `n = n + item`). `fuzz_s7_066` is one of them and is pinned in `golden.test.ts` as such.

## Phase 3: the host

**Branch kind:** `pybot/`. **Depends on:** Phase 2 and S0b-1. Output: `src/pybot/host/`.

| ID   | Story                                                                                                                                                                   | Build model, effort | Tests model, effort                                           | Review             | Size |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | ------------------------------------------------------------- | ------------------ | ---- |
| S3-1 | As a player, my script reads a fog-safe, read-only, lazy projection of the game built from `observe()`                                                                  | Sonnet 5.5, high    | Sonnet 5.5, medium (fog property), Haiku 5.5, medium (fields) | Sonnet 5.5, medium | L    |
| S3-2 | As a player, returned commands are planned through the registry and rejected if they would change nothing (shadow reducer call)                                         | Sonnet 5.5, high    | Haiku 5.5, medium (one scenario per verb)                     | Sonnet 5.5, medium | L    |
| S3-3 | As a player, native queries answer route and market questions cheaply                                                                                                   | Sonnet 5.5, medium  | Haiku 5.5, medium (slow reference implementation)             | Sonnet 5.5, low    | M    |
| S3-4 | As a player, a prelude of step helpers (`survey_step`, `mine_step`, `trade_step`, `travel_step`, `minigame_step`, `sort_by`) is available through `from pybot import *` | Sonnet 5.5, medium  | Haiku 5.5, medium                                             | Sonnet 5.5, low    | M    |
| S3-5 | As a developer, the PyBot API is typed in `pybot-stubs/` and a contract check fails when the stubs, their docstrings and the command registry disagree                  | Sonnet 5.5, high    | Haiku 5.5, medium                                             | Sonnet 5.5, medium | M    |

- **S3-1 charter:** scrambling every hidden field of the state leaves the projection unchanged; hidden and
  nonexistent ids give byte-identical errors; records are frozen; the projection field list equals the tables in
  [API.md](API.md); no reference to `GameState` escapes.
- **S3-2 charter:** each verb in API.md: legal state gives the expected action list, illegal state gives a
  rejection with a clear message, wrong argument types fault; the host never accepts a payload argument.
  Add a test that an open minigame and a pending result never time out while PyBot is halted (verified in the engine, PB-149); OQ-10 is settled (PB-134).

- **S3-5 charter:** a spike renders one stub module with mkdocstrings before the rest is written
  ([API-DOCS.md](API-DOCS.md#2-single-source-of-truth-typed-stubs)). The contract script implements rules R1 to R5 with
  `ast` only, and each rule has a failing fixture. `pybot-stubs/manifest.json` is generated by a Node script from
  the registry, and its `--check` fails when it is stale. No stub imports the engine or runs code. `dist-pybot-docs/`
  goes in `.gitignore`. The CI job is S7-4, because `.github/workflows/**` is a protected file.

## Phase 4: the runner

**Branch kind:** `pybot/`. **Depends on:** Phase 3. Output: `src/pybot/runner/`, a headless harness in tests.

| ID   | Story                                                                                                                                    | Build model, effort | Tests model, effort                    | Review             | Size |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | -------------------------------------- | ------------------ | ---- |
| S4-1 | As a player, my script runs when something I care about changes, plus every 10 game-seconds, and never twice in the same instant         | Sonnet 5.5, high    | Haiku 5.5, medium (charter in SPEC.md) | Sonnet 5.5, medium | M    |
| S4-2 | As a player, a run either commits a command and memory together or leaves everything untouched, with safe-idle behaviour and arbitration | **Opus 5.5, high**  | Sonnet 5.5, medium                     | Sonnet 5.5, high   | L    |
| S4-3 | As a maintainer, a headless harness plays the game at the real tick cadence, with tick-invariance proof for any fast-forward             | Sonnet 5.5, high    | Haiku 5.5, medium                      | Sonnet 5.5, medium | M    |

- **S4-2 deliverable:** `step()` exactly as in [SPEC.md](SPEC.md#4-a-run-step-by-step); the fault table; the
  per-phase safe-idle table as data with a test per row; AutoBot exclusivity; captain override; the offline
  wake run. **Charter:** fault at every possible point leaves state, memory and RNG deep-equal to before
  (property); a command and its commit are one unit; a rejected command faults once and stops; PyBot never emits
  a command in a phase the registry forbids.
- **S4-3:** reuse the tick cadence from `tickCadenceMs`; any skip-ahead is allowed only with a test that the
  fingerprint trace equals the step-by-step trace (see `src/engine/tickInvariance.test.ts`).

## Phase 5: reference script

**Branch kind:** `pybot/`. **Depends on:** Phase 4. [Owner, PB-005]

| ID   | Story                                                                                                                                    | Build model, effort                                       | Tests model, effort | Review             | Size |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ------------------- | ------------------ | ---- |
| S5-1 | As a player, I have a reference script that wins the game using only PyBot commands                                                      | Sonnet 5.5, high                                          | (S5-2)              | Sonnet 5.5, medium | L    |
| S5-2 | As a maintainer, an acceptance test runs the reference script on five fixed seeds and requires a win, no faults and a stable result hash | Haiku 5.5, medium (template: `endgameSimulation.test.ts`) | (is the test)       | Sonnet 5.5, low    | M    |

- Keep iteration cheap: run only the acceptance file, print one line per seed (phase reached, credits, fault),
  never the full log. If the script cannot win because the API lacks a verb, **stop and report** instead of
  adding a verb outside Phase 3.
- Seeds are chosen when the story starts and recorded here (OQ-20).

**Gate G1** follows ([Gates](#gates)).

## Phase 6: PyBotIDE

**Branch kind:** `pybot/`. **Depends on:** G1. Output: `pybot-ide/`, `src/pybot-ide/`, `vite.pybot-ide.config.ts`,
`playwright.pybot-ide.config.ts`, `tests/pybot/ide/`.

| ID   | Story                                                                                                                            | Build model, effort                                    | Tests model, effort                   | Review             | Size |
| ---- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------- | ------------------ | ---- |
| S6-1 | As a developer, the IDE builds and previews on its own (Vite config, scripts, shell from elemental components, soft size budget) | Sonnet 5.5, medium                                     | Haiku 5.5, medium                     | Sonnet 5.5, low    | M    |
| S6-2 | As a player, I edit with colours, four-space Tab, auto-indent and live Check squiggles (CodeMirror 6)                            | Sonnet 5.5, medium                                     | Haiku 5.5, medium                     | Sonnet 5.5, low    | L    |
| S6-3 | As a player, my scripts persist in a versioned IndexedDB library with import and export                                          | Haiku 5.5, medium                                      | (Haiku 5.5, medium, `fake-indexeddb`) | Sonnet 5.5, low    | M    |
| S6-4 | As a player, I start from a new seed or an imported save and see "What the script sees" beside a labelled "Engine truth"         | Sonnet 5.5, medium                                     | Haiku 5.5, medium                     | Sonnet 5.5, low    | M    |
| S6-5 | As a player, I run a Trial run or Step and see the command, memory, console, and a fault with line, stack and a copyable dump    | Sonnet 5.5, medium                                     | Haiku 5.5, medium                     | Sonnet 5.5, low    | M    |
| S6-6 | As a maintainer, Playwright journeys cover the IDE's core flows against the production build                                     | Haiku 5.5, medium (Sonnet 5.5, medium to debug flakes) | (is the test)                         | Sonnet 5.5, medium | M    |
| S6-7 | As a player, the language and API reference appears in the IDE, generated from the same tables as these docs                     | Haiku 5.5, low                                         | Haiku 5.5, low                        | none               | S    |

- New elemental primitives get a Storybook story first (CLAUDE.md). Use elemental components only.
- **Effect-free by construction.** Follow the technique table in [QUALITY.md](QUALITY.md#how-the-ide-works-with-no-effects):
  one `useReducer` root, event handlers for persistence and runs, `use(promise)` for the initial load, CodeMirror owns its
  text, and exactly one counted ref callback for the editor mount, which needs the owner's `guards/` approval first. If a
  case is not in the table, stop and ask.
- **S6-6** implements the thirteen journeys in [TESTING.md](TESTING.md#browser-uat-for-the-ide-l10). Selectors use
  roles and text. Use one port variable (like `E2E_PORT`), never a hard-coded port.

## Phase 7: deploy

**Branch kinds:** `guards/` for the workflow, `pybot-deploy/` for the service-worker line (needs G1).
**Depends on:** Phase 6, G1. [PB-098]

| ID   | Story                                                                                                                                                          | Branch                                                           | Build model, effort | Tests model, effort | Review             | Size |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------- | ------------------- | ------------------ | ---- |
| S7-1 | As a maintainer, the deploy workflows build the IDE and copy it to `dist/pybot-ide/` (nothing is published by the PR itself)                                   | `guards/`                                                        | Sonnet 5.5, medium  | (CI run)            | Sonnet 5.5, low    | S    |
| S7-2 | As a maintainer, the service worker cannot hijack `/pybot-ide/`, proved by a deployed-path Playwright test, and the bundle proof is on                         | `pybot-deploy/`                                                  | Sonnet 5.5, medium  | Haiku 5.5, medium   | Sonnet 5.5, medium | S    |
| S7-3 | As a maintainer, a read-only smoke script checks the live IDE URL after a deploy                                                                               | `pybot/`                                                         | Haiku 5.5, low      | Haiku 5.5, low      | none               | S    |
| S7-4 | As a maintainer, the API reference is built with `mkdocs build --strict` and served at `/pybot-docs/` from the same Pages artifact, outside the service worker | `guards/` (workflow and CI job), then `pybot-deploy/` (denylist) | Sonnet 5.5, medium  | Haiku 5.5, medium   | Sonnet 5.5, low    | S    |

- Land S7-1 and S7-2 together or S7-2 first (the denylist is harmless alone), never S7-1 alone: with the copy
  but no denylist, the IDE URL would show the game.
- Do not trigger a real deploy to test. The deployed-path test serves the combined `dist/` locally.

- **S7-4 charter:** the deploy workflows gain the steps in [API-DOCS.md](API-DOCS.md#5-build-and-pages-deployment).
  A `ci.yml` job, `PyBot API docs`, runs the contract check and the strict build on PyBot-touching paths and reports
  success when it is skipped, as the docs-only classifier does. The route is added to `navigateFallbackDenylist` on a
  `pybot-deploy/` branch, with S7-2 or after it. The deployed-path test serves the combined `dist/` locally. The owner
  decides whether the job becomes a required check; branch protection is outside the repo.

**Gate G2** follows. It records that the game bundle was byte-identical and the one mobile-side line was reviewed.

## Phase 8: mobile integration

**Branch kind:** `pybot-integration/` (needs G2). **Depends on:** G2. Flag off by default. This is the only
phase that touches `GameState`, the save format and mobile UI.

| ID   | Story                                                                                                                                                                          | Build model, effort                                         | Tests model, effort                                         | Review             | Size |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- | ----------------------------------------------------------- | ------------------ | ---- |
| S8-1 | As a player, my save holds PyBot's state, old saves load unchanged, and the reducer applies `PYBOT_STEP` as one atomic action                                                  | **Opus 5.5, high**                                          | Sonnet 5.5, medium (save-fuzz charter), Haiku 5.5, medium   | Sonnet 5.5, high   | L    |
| S8-2 | As a player, a plain driver function (no new hook, no effect) runs PyBot on ticks and on wake from the existing tick path, with captain override and AutoBot exclusivity wired | Sonnet 5.5, high                                            | Haiku 5.5, medium                                           | Sonnet 5.5, medium | M    |
| S8-3 | As a player, I see a Comms sub-tab (StarBot, PyBot, Log) and a Star Map status pill                                                                                            | Sonnet 5.5, medium                                          | Haiku 5.5, medium (RTL, stories, iPhone-profile Playwright) | Sonnet 5.5, low    | L    |
| S8-4 | As a player, I control PyBot from StarBot with `pybot status`, `activate`, `deactivate`, `test`, `reset memory`, `list scripts`, `pybot log`                                   | Sonnet 5.5, medium (follow the `new-starbot-command` skill) | Haiku 5.5, medium                                           | Sonnet 5.5, low    | M    |
| S8-5 | As a player, wins earned under PyBot are labelled "Automated" in the end-game summary                                                                                          | Haiku 5.5, medium                                           | Haiku 5.5, medium                                           | Sonnet 5.5, low    | S    |
| S8-6 | As an owner, a `wip` feature flag keeps everything off, and tests prove the game is unchanged with it off                                                                      | Sonnet 5.5, medium                                          | Haiku 5.5, medium                                           | Sonnet 5.5, medium | M    |

- **S8-1 charter:** a save from before PyBot loads and round-trips unchanged; a fuzzed `pybot` slice (wrong
  types, huge memory, bad version) never crashes the loader (it resets the slice to IDLE); `PYBOT_STEP` applies
  the command and the commit together or neither; a gameplay action outside `PYBOT_STEP` pauses PyBot; the
  reducer imports nothing from `src/pybot` (it stays language-blind: the driver passes data in).
  Verify the save scheduler writes the compound action as one save.
- **S8-6:** with the flag off, the existing Playwright and Vitest suites pass unchanged and a test asserts
  no PyBot element renders. Decide OQ-14 (CodeMirror in the PWA or paste/import only) with the owner here.
- **G3** follows: the owner's optional device check, then a tiny PR flips the flag.

## Phase 9: programmable game entities (future)

**Branch kind:** `docs/` for S9-1, then `pybot-integration/` (these stories touch `GameState`, saves and the
engine). **Depends on:** G3 (Phase 8 shipped and the flag enabled) and the owner's approval of S9-1. [Owner, PB-151]

The goal: after PyBot runs the player's ship, the same VM, language and sandbox can drive **other game
entities**: enemy NPCs, space probes and automated mining operations. Direction only today. S9-1 designs it
before any entity is built, and S9-2 to S9-4 do not start until the owner approves S9-1.

| ID   | Story                                                                                                                                                            | Build model, effort | Tests model, effort | Review             | Size |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | ------------------- | ------------------ | ---- |
| S9-1 | As an owner, I have an approved design for running many programs on one VM (an entity contract), so each entity class can be added without changing the language | **Opus 5.5, high**  | (design only)       | Sonnet 5.5, high   | M    |
| S9-2 | As a player, I program my space probes in Python, so a probe fleet runs my survey rules while I do something else                                                | Sonnet 5.5, high    | Haiku 5.5, medium   | Sonnet 5.5, medium | L    |
| S9-3 | As a player, I program automated mining operations in Python, so a mining outpost follows my rules for what to extract, hold and sell                            | Sonnet 5.5, high    | Haiku 5.5, medium   | Sonnet 5.5, medium | L    |
| S9-4 | As the game, enemy NPCs such as pirates are driven by game-authored Python programs that run on the same VM and are reproducible from the seed                   | Sonnet 5.5, high    | Haiku 5.5, medium   | Sonnet 5.5, high   | L    |

- **S9-1 deliverable:** a design PR that adds decision rows to [DECISIONS.md](DECISIONS.md), a "programmable
  entities" section in [SPEC.md](SPEC.md#10-future-programmable-entities-phase-9) made concrete, and an
  owner question list. It must settle, with the engine code as evidence (`probeEngine`, `pirates`, `mining`):
  - **Entity contract.** One `ENTITY_CLASSES` registry beside `COMMANDS`: per class its projection fields, its
    allowed commands (default deny, as PB-100), its trigger fingerprint, and its budgets.
  - **Fairness and fog.** An entity script sees only what that entity could see. An NPC never reads the
    player's hidden state, and a probe never reads systems it has not reached.
  - **Determinism.** Each entity gets its own random stream derived from the run seed and the entity id, so
    adding or removing one entity never changes another's draws. The headless run stays reproducible.
  - **Budgets.** Per-entity limits from `PYBOT_LIMITS` plus a **global per-tick budget** shared by all
    entities, and a rule for what happens when the global budget runs out (defer, never skip silently).
  - **Authors and trust.** Player-authored programs are untrusted and sandboxed as in Phase 2. Game-authored
    NPC programs ship with the game, pass the same Check and tests, and are not editable by the player.
  - **State and saves.** What is saved per entity (source snapshot, memory, random state), the size caps, and
    the save migration.
  - **Arbitration.** How a human order, AutoBot and an entity program share one entity, extending PB-025.
  - **Acceptance.** For each class a headless test, in the style of S5-2, that plays a fixed seed with the
    entity programmed and requires no faults and a stable result hash.
- **S9-2 to S9-4:** one entity class each, in the order the owner chooses after S9-1. Each reuses the Phase 2
  VM and the Phase 3 host pattern (projection, command planning through the registry, shadow reducer call)
  with its own class entry. The language does not change. If a story needs a new language feature, stop: it
  belongs on the ladder ([LANGUAGE.md](LANGUAGE.md#10-the-ladder-after-v1)), not here.
- **Test charter (every Phase 9 story):** fog per entity (scrambling state the entity cannot see leaves its
  projection unchanged); one entity's fault never halts another; adding an entity does not change another's
  random draws; a rejected command is a fault for that entity only; the saved state round-trips; the acceptance
  run is reproducible from the seed.
- **Stop and report if:** S9-1 is not approved; the change would alter how an existing, unprogrammed entity
  behaves when no program is attached (default behaviour must be byte-identical); or a limit would have to be
  raised for the player's own ship.

## Status

Update this table in each PR. "Cost" is the actual share of a weekly allowance, so the model table can be tuned
(OQ-24).

| Story  | Status      | PR   | Cost | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------ | ----------- | ---- | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S0a-1  | done        | #318 |      | `ENGAGE_WARP` first leg and port flags are derived by the engine; `TICK` is finite and capped at `MAX_TICK_SECONDS` (24 h, a clamp, not a reject)                                                                                                                                                                                                                                                                                                                                                                                                                            |
| S0a-2  | done        | #320 |      | The pirate toll is always `computePirateToll`; `ADVANCE_MINING` is no longer a `GameAction`, and only the mining timer credits cargo                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| S0a-3  | done        | #322 |      | Credit, energy and bankruptcy-limit `DEBUG_*` handlers only in a developer build; minigame `DEBUG_*` not gated yet                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| S0a-4  | done        | #340 |      | Hostile-payload suite over every action and phase, plus a UI-payload table from real call sites                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| S0b-1  | done        | #337 |      | `src/engine/commands.ts`: callers, risk and payload keys per action; only `MINIGAME_ACKNOWLEDGE_RESULT` has a `pybot` name (OQ-10)                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| S0b-2  | done        |      |      | No separate change: INTENT_LEDGER parity test shipped with S0b-1 (#337).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| S0c-1  | done        | #353 |      | `pybotScopeGuard.mjs` and `pybotBundleProof.mjs`, run from `guards/run.mjs` and the bundle budget check.                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| S0c-2  | done        | #341 |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| S0c-3  | done        | #341 |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| S0c-4a | done        | #341 |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| S0c-4b | done        | #341 |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| S0c-5  | done        | #342 |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| S1-4   | done        | this |      | `scripts/pybot/golden.py` writes `tests/pybot/golden/run.json` from `tests/pybot/corpus/run/`; `npm run pybot:golden -- --check`.                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| S1-1   | done        | #345 |      | Pre-pass, Peggy grammar, typed AST, golden vs CPython 3.12. Its depth and chain limits were accepted by the owner (PB-156).                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| S1-2   | done        | #347 |      | One plain-English message per refusal, with line and column; scope matches CPython symtable on 29 programs; spans fixed.                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| S1-3   | done        | #350 |      | `npm run pybot:sync` regenerates the parser; `-- --check` and a node Vitest test fail on a stale file (no CI step: `ci.yml` is protected). Merged from a `t3/` branch (PB-157).                                                                                                                                                                                                                                                                                                                                                                                              |
| S2-1   | done        | this |      | `src/pybot/vm/`: values (int/float tags), operators, calls, statements, loops, run contract, pure metering (10,000 instructions, 64 frames, 10,000 allocations), CPython error names. Charter for S2-2 to S2-6 pinned in `charter.test.ts`. Goldens owned in `golden.test.ts`.                                                                                                                                                                                                                                                                                               |
| S2-2   | done        | this |      | `src/pybot/vm/`: `//`, `%`, exact int `**`, `round`, `int`, `float`, `str`, `bool`, CPython float text, 33 new goldens. Float or negative `**` faults (PB-138). `print` and `float_printing` go to S2-4. L4 waits for S2-7.                                                                                                                                                                                                                                                                                                                                                  |
| S2-3   | done        | this |      | `src/pybot/vm/`: str, list, tuple, dict and views; `len`, `list`, `tuple`, `dict`; 24 methods; copy-on-update places; size, copy and work budgets; 84 goldens. `list_aliasing` moves to S2-8. L4 waits for S2-7.                                                                                                                                                                                                                                                                                                                                                             |
| S2-4   | done        | this |      | `src/pybot/vm/`: builtins `abs`, `min`, `max`, `sum`, `any`, `all`, `range`, `sorted`, `enumerate`, `zip`, `reversed`, `print`; `math` (`floor`, `ceil`, `sqrt`, `fabs`, `inf`, `pi`); `import math` and `from math import` run; `random` and `pybot` are refused at run time until S2-5 and S3-4; one-time iterators (Check `iterator.kept`); console of 20 lines of 200 characters, kept on a fault; `math_and_random` golden moves to S2-5 (PB-049 excludes `random.seed`). 13 new corpus programs. `print` is done here (float text was S2-2).                           |
| S2-5   | done        | #366 |      | `src/pybot/vm/random/`: CPython MT19937 as plain data (seeding, `getrandbits`, `random()`), and `random`'s functions: `random`, `uniform`, `randint`, `randrange`, `choice`, `shuffle` (in place) and `sample`. Each draw costs 5 instructions; the state is saved with the run and restored on a fault. Charter: 200 seeds x 1,000 draws, sizes 0 to 50, against CPython digests in `tests/pybot/golden/random.json` (`python scripts/pybot/random_oracle.py`). `math_and_random` moves to Check, because its `random.seed` is refused (PB-049).                            |
| S2-6   | done        | this |      | `src/pybot/vm/`: every fault carries its call stack (`frames` in the state, `trace.ts`); `RunReport` gives `memory` and `usage`; `memory.ts` holds the JSON-only rule (`MemoryTypeError`) and the 64 KB cap in one bounded walk, checked at each store; any fault rolls back memory and the generator; a receiver rebuilt by a method call is charged to `copiedElements`. Adversarial corpus runtime rows, memory, trace, counters and `__proto__` tests added. Open: how floats are encoded in saved memory (needed by S4-2 and S8-1); L10 waits for the IDE in Phase 8.   |
| S2-7   | done        | this |      | `scripts/pybot/fuzz/` and `npm run pybot:fuzz:diff`: a seeded generator of programs runs each under CPython (one batch, 0.25 s a program) and under PyBot. A difference is classified and minimised line by line (ddmin) into `tests/pybot/corpus/run/fuzz_*.py`, then golden regenerates. Permitted faults and the 20-line console cap are not differences. 5,000 programs at seed 7: no differences. Sample: `fuzz_s7_000` to `fuzz_s7_099`. Aliasing stays with S2-8 (the generator never binds bare collection names). L4 covered.                                       |
| S2-8   | done        | this |      | `src/pybot/check/alias/`: Check refuses a list or dict changed in place unless it is fresh, one way to reach, one level deep, not read by a loop and not kept a second time; `memory[key]` stays allowed; 13 `alias.*` messages with a fix. L1 to L5 done, including the fuzzer's `--shapes aliasing` (10,000 programs, 0 mismatches). Cost: 0.4% of S2-7's programs are refused for `+=` on a name not provably a number (fix: `n = n + x`). See [LANGUAGE.md](LANGUAGE.md#collections-are-copied-on-update-owner-pb-125-pb-126).                                           |
| S3-1   | partial     | this |      | `src/pybot/host/`: the host globals `ship`, `system`, `universe`, `market`, `contracts`, `loans`, `probes`, `codex`, `minigame`, `clock`, built lazily from `observe()`; a `record` value in the VM with read-only attributes; each global charged once per run. Fog, frozen-copy and field-list charters pass; sabotage recorded in the PR. Not built, see API.md section 2: `finances`, `legal`, `hop.first_leg`, `universe` neighbours and lanes, loan terms, `minigame` result fields. Check refuses `ship.x = 1` and the VM refuses it at run time (`NotYetSupported`). |
| S3-2   | partial     | this |      | `src/pybot/verbs/` (34 verbs, each with its ledger intents; a test reads API.md section 1 for names and parameters), `vm/verbs.ts` (a call checks its arguments and returns a command value), `host/planCommand.ts` (planned through the playkit ledger, shadow reduce, registry rule injected), `host/runAndPlan.ts` (refusal is `CommandRejected` at the call's line, with rollback) and the `legal` global. Not done: the registry `pybot` lines and the `acknowledge_result` verb (see the to-do list).                                                                  |
| S3-3   | partial     | this |      | `src/pybot/queries/` (seven native queries: cheapest route by energy, then seconds; `nearest_port`, `best_sell`, `cargo_value`), `vm/queries.ts` (checked like a verb, costs from the table, a tuple is one allocation), and `host/hostScope.ts` `hostOf` (the known map joins `HostInput`). `from pybot import route_cost` runs; the helper library does not. Not done: `universe.neighbours` and `universe.lanes_from` (records have no methods yet); `best_sell` reads the current port only (no price memory). Mutation (L6) is CI-only.                                 |
| S3-4   | done        | this |      | `src/pybot/prelude/helpers.py` is the library source, committed as `helpers.generated.ts` by `npm run pybot:sync`. `from pybot import *` binds its public helpers and queries (`src/pybot/vm/prelude.ts`); a helper reads its own names, so a script's def of the same name changes nothing. Native query `next_hop` (S3-3 routes) lets `travel_step` plot. `minigame_step` waits on a held result (`_helper_assisted`). L9: survey then travel, with the real reducer, in `acceptance.test.ts`. Seven sabotages, each caught. Open: see the to-do list.                     |
| S3-5   | partial     | this |      | `scripts/pybot/api_contract.py` checks R1 to R5 and the stub rules H1 and H2 with `ast` (fixtures in `tests/pybot/contract/`, one failing fixture per rule). `scripts/pybot/buildApiManifest.mjs` writes the R4 manifest from the registry. Spike: mkdocs 1.6.1 with mkdocstrings renders a `.py` stub under `--strict`, so the PB-153 layout holds. Not committed, see the to-do list: `pybot-stubs/` and its manifest, the `.gitignore` line, and R4 field parity.                                                                                                         |
| S4-1   | not started |      |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| S4-2   | not started |      |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| S4-3   | not started |      |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| S5-1   | not started |      |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| S5-2   | not started |      |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| G1     | pending     |      |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| S6-1   | local       | this |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Local IDE: Vite build, shell, CodeMirror editor with Check squiggles, starter script, soft budget (PB-158 to PB-165). Pages publish waits for the guards and lint PRs. |
| S6-2   | not started |      |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| S6-3   | local       |      |      | Local IDE library: versioned IndexedDB scripts store, Export and Import (file or paste), refused newer-language scripts, "Not saved" fallback. Publishing waits for G1.                                                                                                                                                                                                                                                                                                                                                                                                      |
| S6-4   | not started |      |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| S6-5   | not started |      |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| S6-6   | not started |      |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| S6-7   | not started |      |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| S7-1   | not started |      |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| S7-2   | not started |      |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| S7-3   | not started |      |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| S7-4   | partial     | this |      | Markdown-only docs site (`mkdocs.pybot.yml`, nav over `docs/pybot/`, `prompts/` excluded) published early on owner request, 2026-12-21. Strict build passes. The `/pybot-docs/` denylist entry is already on main. The API reference section stays empty until `pybot-stubs/` is committed (PB-153). Workflow step on a `guards/` branch, merged after the `pybot/` PR. ([API-DOCS.md](API-DOCS.md#5-build-and-pages-deployment))                                                                                                                                            |
| G2     | pending     |      |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| S8-1   | not started |      |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| S8-2   | not started |      |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| S8-3   | not started |      |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| S8-4   | not started |      |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| S8-5   | not started |      |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| S8-6   | not started |      |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| G3     | pending     |      |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| S9-1   | not started |      |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| S9-2   | not started |      |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| S9-3   | not started |      |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| S9-4   | not started |      |      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

**Totals:** 55 stories, plus three gates. Built by Opus 6, Sonnet 41, Haiku 8 (S3-5 and S7-4 add two Sonnet builds). Phase 2 and Phase 8 hold the largest costs; Phase 9 is future work and is designed in S9-1 before it is built.

## To-do: unfinished work items

Open items after S3-1 (PR #380, merged as b228482d), updated in S3-2 and S3-3. A PR that finishes an item ticks it here.

- [x] Check refuses an attribute assignment such as `ship.credits = 1` with its own code (`assign.attribute`) and a plain-English message that names the attribute, line and column. The VM still refuses it at run time if Check is bypassed. Charter: `src/pybot/check/attributeAssign.test.ts`.
- [x] Structural no-GameState-escape test: every value of all ten host globals is a Value tree, every record is frozen, and nothing is shared with GameState. Charter: `src/pybot/host/noGameStateEscape.test.ts`.
- [ ] [perf] cost measurement (task 3) is blocked: `eslint-rules/pybot.cjs` bans `performance` in every PyBot test file, so the timing test cannot live in PyBot territory. The numbers are in the PR. Owner decision needed.
- [ ] Owner confirmations, not yet asked: where `ship.hop.first_leg` belongs (API.md lists it under the hop, but it describes the plotted route); the sub-record field names in API.md section 2 (contracts, probes, market prices); the number tags (energy and seconds float, counts and credits int).
- [ ] Blocked on a non-PyBot PR (`src/playkit/observe.ts` is shared with StarBot, so it needs owner approval first): `finances` (maintenance due, loan payment due, bankruptcy limit), the loan terms for `loans`, and `minigame.result_pending` and `minigame.attempt`. Each needs a new field on the observe() Observation, in its own `feat/` PR with `observe.test.ts` updated.
- [x] `legal` (S3-2) and identical refusals for a hidden id and a nonexistent id in every id-taking verb (S3-2, `planCommand.test.ts`).
- [ ] Owner decision, S3-2: the registry does not name the verb actions yet. The planner's default-deny rule is injected, so nothing reads `COMMANDS` in PyBot. Adding the `pybot` lines to `src/engine/commands.ts` breaks `src/playkit/commandRegistry.test.ts`, whose charter pins exactly one `pybot` name (S0b-1). That test is outside PyBot territory, so a `pybot/` branch may not change it. Decide how the charter moves (a `guards/` exception, or a non-PyBot PR first).
- [ ] `acknowledge_result()` is reserved and raises `NotYetSupported`. It needs `minigame.result_pending` from `observe()`, the blocked item below.
- [ ] Owner confirmation, S3-2: API.md now gives `save_route()` and `load_route()` no slot (the engine has one saved course) and `launch_probe(tier, direction)` (the ledger needs the direction).
- [ ] Owner decision, S3-4: nothing undocks a ship from a spaceport. `UNDOCK_TO_ORBIT` is legal in `SPACEPORT_WELCOME`, but its registry entry (`src/engine/commands.ts`) does not list `pybot`, so a script that docks waits there and `survey_step` and `travel_step` return None. An `undock()` verb needs the registry decision above, and the mobile game is not touched.
- [ ] Blocked on the same observe() PR: `minigame_step` cannot acknowledge a held result. Until `minigame.result_pending` exists, it waits, and the player acknowledges. Then it calls `acknowledge_result()` and the wait goes.
- [ ] `universe.neighbours(id)` and `universe.lanes_from(id)`: the known map is in the host since S3-3, but a record has no methods, so the VM needs a record-method path first (a later story). `clock.offline_seconds` and `clock.run_count` (S4 supplies the real values through RunnerClock)
- [ ] Owner decision, S3-3: `best_sell` and `cargo_value` read the port the ship is in only, because the engine keeps no price memory for other ports. A memory of seen quotes would be a non-PyBot engine PR.
- [ ] Owner confirmation, S3-3: the caller (the S4 runner) builds the known map with the engine's `getKnownUniverseSubgraph` and `getEdgeTravelMetrics`, so PyBot's core never imports the engine map code. The S3-3 tests build it the same way.

- [ ] Owner decision, S3-5: `pybot-stubs/`, `pybot-docs/`, `mkdocs.pybot.yml`, `requirements-docs.txt` and the `dist-pybot-docs/` line in `.gitignore` are outside PyBot territory (`scripts/guards/pybotScopeGuard.mjs`), so a `pybot/` PR cannot carry them. PB-153 (the stub layout) is still Proposed. Approve the paths and add them to territory through a `guards/` PR, or choose another home. The stubs and `pybot-stubs/manifest.json` wait on this.
- [x] S7-4 early publish (owner, 2026-12-21): the Python docs go to `/pybot-docs/` before the stubs exist, so the owner can read them and evaluate the IDE. Built from `docs/pybot/` only, as markdown, with no mkdocstrings `:::` blocks. G1 is already approved, so the denylist coupling is allowed.
- [ ] Owner decision, S7-4: the contract check (`api_contract.py`) runs only when `pybot-stubs/pybot/` exists. Without this, `main` stays red, because the S7-4 step fails on the missing stubs (CI run 50824499542). The default taken is "skip while absent, strict once present". Confirm, or choose to commit stubs first.
- [ ] Owner decision, S7-4: the public site shows every design doc in `docs/pybot/` except `prompts/`. The repo is public, so these files are already readable on GitHub. Confirm, or name files to leave out (for example `DECISIONS.md` or `PLAN.md`).
- [ ] Owner decision, S7-4: the merge order is fixed. The `pybot/` PR (`mkdocs.pybot.yml`, docs, this plan) merges first, then the `guards/` PR (workflow steps and the `.gitignore` line). The reverse order breaks the deploy again.
- [ ] Owner decision, S3-5: R4 compares the stub verbs with the registry's `pybot` names, and only `acknowledge_result` has one. Until the S3-2 registry decision above is made, every stubbed verb fails R4.
- [ ] S3-5, not built: R4 field parity (telemetry field names against the projection). The projection lives in `src/pybot/host/`, and S3-1 is still partial.

## Proposed CLAUDE.md and AGENTS.md paragraph (story S0c-3)

Not edited by this design PR. Proposed text:

> ## PyBot Program
>
> PyBot (in-game Python automation) and PyBotIDE follow `docs/pybot/`. Read `docs/pybot/README.md` and
> `docs/pybot/PLAN.md` before touching it. PyBot territory is `src/pybot/`, `src/pybot-ide/`, `pybot-ide/`,
> `docs/pybot/`, `scripts/pybot/`, `tests/pybot/`, `vite.pybot-ide.config.ts` and
> `playwright.pybot-ide.config.ts`. A PR that changes PyBot territory must be on a `pybot/` branch and may not
> change the engine, components, hooks, lib or minigames; any other branch may not change PyBot territory.
> `scripts/guards/pybotScopeGuard.mjs` enforces this, and ESLint and `depcruise` enforce the import
> direction (`src/pybot` is pure; nothing outside imports it before the Phase 8 integration). Do not add a
> PyBot reference to the mobile game before gate G2 in `docs/pybot/GATES.md`. Every PyBot story ships its own
> automated tests across the pyramid in `docs/pybot/TESTING.md`; there is no manual QA. PyBot code is a functional core: no `useEffect` or other
> unapproved hook, no `as`, `!`, suppressions or mutation outside the confined files, and every exception is approved by
> the owner through a `guards/` PR that raises `scripts/guards/pybot-ratchet-baseline.json` (`docs/pybot/QUALITY.md`).
