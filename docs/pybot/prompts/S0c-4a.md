# PyBot story S0c-4a: CI runs the IDE Playwright job and the mutation workflows include `src/pybot/**` (workflow files)

> Derived from `docs/pybot/PLAN.md` and `docs/pybot/DECISIONS.md`. If this brief disagrees with them, they win; say so and stop. Story 10 of 53 in plan order.

You are implementing **one** PyBot story, **S0c-4a**, in this repository. Everything the owner decided that bears on it is in this file or in the files it points to.
Read the files in "Read before you code" before you write anything. Where a later decision row contradicts an earlier one, the later row wins.

## Setup

- **Phase:** Phase 0c: scope guard and lint rules
- **Model and effort:** the story row below. Set them before you start.
- **Branch:** begin the branch name with the prefix in the story row or the phase paragraph (`fix/`, `feat/`, `guards/`, `lint/`, `pybot/`). Until story S0c-1 lands, any name works.
- **Preconditions:** named in the phase paragraph. Check `git log origin/main` and the Status table in `docs/pybot/PLAN.md`. If a dependency is not merged, stop and say which one.
- **Note from the owner's side:** Workflow files cannot run locally. Verify by the PR's own CI run and `actionlint` if available. Do not deploy anything to verify.

## The story

Three branch kinds, because the files are protected ([CLAUDE.md](../../CLAUDE.md) "Protected Guardrail Files").
**Depends on:** 0b merged (so the registry exists to guard). **Owner approval needed** for guardrail edits.

- **ID:** S0c-4a
- **Story:** As a maintainer, CI runs the IDE Playwright job and the mutation workflows include `src/pybot/**` (workflow files)
- **Branch:** `guards/`
- **Build model, effort:** Sonnet 5.5, medium
- **Tests model, effort:** (CI itself)
- **Review:** Sonnet 5.5, low
- **Size:** S

## Requirements and charter (from PLAN.md)

- **S0c-4a note:** workflow files cannot be run locally. Verify by the PR's own CI run and `actionlint` if
  available; do **not** deploy anything to verify.

- The design PR's own branch (`t3/pybot-design-spec`) predates the guard and is fine.

## Owner decisions that bind this story

These are the owner's own answers, quoted from `docs/pybot/DECISIONS.md`. Treat them as settled; do not reopen one. **Owner** means the owner answered; **Delegated** means the owner said "your wisdom"; **Proposed** means the author's default, not put to the owner. If you need a decision that is not here, look it up by id in `DECISIONS.md` (grep `PB-`), and stop and ask if it is not recorded.

| ID     | Decision                                                                                                                                                                                                                                                                                                                                                                                                                         | Tag (and what it supersedes) |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| PB-150 | `DEBUG_*` actions stay callable in every build (this replaces the S0a-3 plan text "register `DEBUG_*` handlers only in developer mode"). The first `DEBUG_*` action of a run sets a persistent engine state flag, and every end-game screen (victory, bankruptcy, skull) shows a note that debug mode was used, so the player knows they cheated. The S0a-4 hostile-payload suite treats `DEBUG_*` as legal cheats, not as bugs. | Owner                        |

## Read before you code

In this order. They are short on purpose; the story needs them.

1. `CLAUDE.md`: repository rules, verification budget, PR workflow.
2. `docs/pybot/README.md`: the six rules (repeated below) and the glossary.
3. `docs/pybot/TESTING.md`: section "CI wiring"
4. `docs/pybot/TESTING.md`: "Rules for every test", "The sabotage check", "Test charters".
5. `docs/pybot/SAFETY.md`: "Branch kinds" and "Territory and shared files" (what this branch may change).

## How to work

1. **Before writing code, post a short plan** in chat: the files you read, the `PB-` ids that constrain your approach, and the test charter. Use the charter above if it has one; otherwise write one in the format of "Test charters" in TESTING.md. Then continue without waiting.
2. Charter first, as `describe` and `it` names in the test files (not comments). Work test-first wherever an oracle exists (CPython goldens, fuzzers, parity tables, existing reducer suites).
3. Iterate with only `npx tsc --noEmit` and the test files you touched. No full suite, build, Playwright or `npm run verify` while iterating.
4. Run the **sabotage check** on every new test file (TESTING.md) and record each result.
5. When ready: `npm run verify` once, fix every FAIL as one batch, run it once more, then `npm run check:fast`.
6. Update this story's row in the Status table of `docs/pybot/PLAN.md` in the same PR.
7. Open a **Draft** PR, run the `pr-audit-handoff` skill once, put the sabotage results in the description, arm auto-merge as CLAUDE.md says, and end the turn. Do not poll CI.

**Done means** (PLAN.md "Definition of done for every story"):

A story is done only when **all** of these are true (this is PB-083, the no-manual-QA rule):

- [ ] Its row in the [feature matrix](docs/pybot/TESTING.md#feature-to-test-matrix) exists, and every `●` layer for that
      feature has tests that pass in CI.
- [ ] A test charter existed **before** the code, and each new test cites a charter line.
- [ ] The sabotage check is recorded for each new test file in the PR description.
- [ ] Every earlier test still passes (nothing was deleted, skipped or loosened to make room).
- [ ] If the story fixes a bug, a test that failed before the fix is included.
- [ ] If the story adds an oracle-backed behaviour, its golden or fuzz cases were committed first.
- [ ] `npm run verify` is green and diff coverage is at least 85 percent.
- [ ] The PR is on the right branch kind and the scope guard passes (once it exists).
- [ ] The quality guard passes: no effects, no hook off the allowlist, budgets met, no new baseline entry unless the owner approved it first ([QUALITY.md](docs/pybot/QUALITY.md)).
- [ ] The status table below is updated.

**Stop and report, do not work around it, if:** a lint rule, boundary or guard blocks you, or you would edit a protected file outside its branch prefix; an owner question appears or a decision you need is not recorded; the same gate is red after two fix attempts (say which and what you tried); the change would alter a payload the UI sends or touch anything outside this story's scope. Never change the mobile game outside Phase 8.

## The six rules (from README.md)

1. **Isolation.** The mobile game is never put at risk. PyBot is built, proven, unit-tested and
   deployed on desktop Chrome first. Hooking it into the mobile game is the **last** step, behind an
   off-by-default flag, and needs an explicit owner go decision. See [PLAN.md](docs/pybot/PLAN.md) gates G1 to G3.
   A CI guard enforces it: a PR that changes PyBot code must be on a `pybot/` branch and may change
   nothing else, and any other branch may not touch PyBot code
   ([SAFETY.md](docs/pybot/SAFETY.md#scope-guard)).
2. **Engine-first.** Scripts never touch `GameState`. A script reads a fog-safe projection and
   returns at most one command per run. The reducer applies it like any other action.
3. **Reject, never differ.** Every program PyBot accepts is valid Python 3.12 and gives the same result
   as CPython. Where PyBot cannot match (huge integers, unsupported syntax) it rejects the program or
   faults. It never computes a different answer.
4. **Parse wide, run narrow.** The grammar recognises more Python than the VM runs, so unsupported
   constructs get a plain-English message, not "syntax error". A typed allowlist says what runs.
5. **Fog of war is a gameplay rule.** Export Save already contains the whole universe, so fog is not a
   secrecy boundary. Scripts must still obey it, and the IDE may show engine truth in a labelled pane.

6. **Clean by construction.** PyBot code is a functional core with no effects and no unnecessary hooks.
   Effects, extra hooks, mutation, assertions and suppressions are ratcheted to zero, and every exception is
   approved by the owner one at a time ([QUALITY.md](docs/pybot/QUALITY.md)).
