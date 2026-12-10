# Guards

Guards are automatic checks that block low-quality code. Tests are the strongest guard. Lint rules catch style problems only. Review still catches a wrong design.

## Tier 1: before any StarBot feature code (W2)

| ID      | Guard                                                                                                                                   | Status  |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| GRD-010 | ESLint `boundaries` knows `playkit` and `starbot`. `starbot` cannot import the reducer.                                                 | DONE    |
| GRD-011 | `dependency-cruiser` has the same rules. Pure layers cannot import `node_modules` packages.                                             | DONE    |
| GRD-012 | Purity bans in `playkit` and `starbot`: `Date`, `performance`, timers, `fetch`, `crypto`, storage, `window`, `document`, `Math.random`. | DONE    |
| GRD-013 | Ban `toLocaleString()` with no locale and `Intl.*` in `playkit` and `starbot`.                                                          | DONE    |
| GRD-014 | `consistent-type-assertions: never` in `playkit` and `starbot`, except `as const`.                                                      | DONE    |
| GRD-015 | `eslint-plugin-vitest`: no focused, disabled, empty, or conditional tests. This is the only new dependency (D-017).                     | DONE    |
| GRD-016 | Coverage floors by folder: `playkit` and `starbot` need 90% lines and 85% branches. The diff gate stays.                                | DONE    |
| GRD-017 | A ratchet script counts `eslint-disable`, `@ts-expect-error`, `as` casts, and `!` assertions. The count must not rise.                  | DONE    |
| GRD-018 | `no-warning-comments` for `TODO`, `FIXME`, and `XXX`. `no-console` in `src`.                                                            | DONE    |
| GRD-019 | A handoff lint checks each `docs/starbot/handoff/W*.md` for the required sections and front matter.                                     | DONE    |
| GRD-020 | An ownership gate: a PR from branch `wN/...` can change only the files in `owns` of `handoff/WN.md`, plus `docs/starbot/**`.            | DONE    |
| GRD-021 | Fix the `Math.random` lint message. It names `src/utils/rng.ts`, which does not exist. It must name `createScopedRng`.                  | DONE    |
| GRD-022 | A comment-density check for `playkit` and `starbot`.                                                                                    | DONE    |
| GRD-023 | One `npm run guards` command runs the new script checks. CI runs it in one job. The `pr-audit-handoff` skill calls it.                  | DONE    |
| GRD-024 | `sonarjs` and `jscpd`.                                                                                                                  | DROPPED |

GRD-024 is DROPPED because the owner approved only one new dependency (D-017).

### How the Tier 1 scripts work

Run `npm run guards -- --base=origin/<base branch>`. CI runs the same command in the "Slop Guards" job.

- Ratchet: counts `eslint-disable`, `@ts-*` suppressions, `as` casts, and `!` assertions in `src` (not tests or stories). The count must not rise above `scripts/guards/ratchet-baseline.json`. After you remove some, run `npm run guards -- --update-ratchet` and commit the lower numbers.
- Comment policy: in `src/playkit` and `src/starbot`, no `TODO`, `FIXME`, `XXX`, no history comments, and at most 12% comment lines in a file that has four or more.
- Handoff lint: every `handoff/W*.md` has the front matter keys and the six sections.
- Ownership gate: a branch `wN/...` may change only the files in `owns` of `handoff/WN.md`, plus `docs/starbot/**` and `docs/CODEBASE_SNAPSHOT.md`. A file in `must_not_touch` is refused. The gate reads the handoff from the base branch, so a PR cannot widen its own `owns`. Other branches skip this check.

`eslint-plugin-vitest` found problems in old tests. Rules that need old tests to change (`no-conditional-expect`) apply only to new layers. Two empty tests were deleted.

## Tier 2: with the skeleton (W3)

| ID      | Guard                                                                                                       | Status |
| ------- | ----------------------------------------------------------------------------------------------------------- | ------ |
| GRD-030 | The `SpokenText` branded type. Only the sanitizer can make one.                                             | DONE   |
| GRD-031 | The exhaustive intent ledger. Each intent needs `risk`, `examples`, and a speech template.                  | DONE   |
| GRD-032 | Executable examples: each example phrase must parse back to its intent.                                     | DONE   |
| GRD-033 | The dead-end detector.                                                                                      | DONE   |
| GRD-034 | The no-oracle test.                                                                                         | DONE   |
| GRD-035 | The speech-hygiene property test.                                                                           | DONE   |
| GRD-036 | The persona copy check.                                                                                     | DONE   |
| GRD-037 | A generated `COMMANDS.md`. CI fails when it differs from the registry.                                      | DONE   |
| GRD-038 | A custom ESLint rule: live-region attributes only inside the `Announcer`. Plus an announcement-budget test. | DONE   |
| GRD-039 | `jsx-a11y` strict mode and `no-autofocus` on the chat and drawer components.                                | DONE   |

The announcement-budget test of GRD-038 arrives with the `Announcer` in W10 (A11-006).

## Tier 3: grows with the work

| ID      | Guard                                                                            |
| ------- | -------------------------------------------------------------------------------- |
| GRD-040 | The playthrough suites a to g as a required check.                               |
| GRD-041 | The determinism matrix under two `TZ` and `LANG` pairs.                          |
| GRD-042 | Playwright and axe on the chat in accessibility mode and on the minigame assist. |
| GRD-043 | The Stryker scope includes `playkit`. It stays advisory and never required.      |
| GRD-044 | A size cap for any LM asset.                                                     |
| GRD-045 | A PR-size advisory.                                                              |

## Tier M: minigame layers (minigame plan)

These guards come from the minigame program (G-nn ids are from its review, kept in git history). They keep game code and StarBot code apart. The WS column names the program PR that added each guard.

| ID      | Guard                                                                                                                                              | Status  | WS       |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | -------- |
| GRD-050 | `playkit` and `starbot` cannot import `src/minigames` or `src/game`. Same ESLint and depcruise mechanism as GRD-010 (G-12).                        | DONE    | MG:B6    |
| GRD-051 | `src/engine` cannot import `src/minigames`. The engine suites also pass with an empty game registry (G-12, G-14).                                  | DONE    | MG:B3,B6 |
| GRD-052 | The determinism bans and the purity bans of GRD-012 cover the sim, def, and oracle files and `kit/` (G-01, G-02).                                  | DONE    | MG:A2    |
| GRD-053 | The comment-policy check covers new files in `src/minigames` and `src/game`. Moved files get an exemption list that only shrinks.                  | PLANNED | MG:B6    |
| GRD-054 | `COMMANDS.md` also lists the `mg` commands of every registered game. Each param has an example that parses back (G-19).                            | PLANNED | MG:E1    |
| GRD-055 | A change of a game's `golden.ts` hash needs a new row in that game's ledger in the same PR (G-10, D-060).                                          | DROPPED | MG:A7    |
| GRD-056 | A game PR (`game/<slug>`, or any PR that edits a game slice) changes only that game, its story and its registration lines (D-052, D-061).          | DONE    | MG:scope |
| GRD-057 | CI runs the scope guard from the base branch, and the ownership gate reads `owns` from the base, so a PR cannot widen its own scope.               | DONE    | MG:scope |
| GRD-058 | A game whose own code throws cannot stop the reducer or hide the assist: the run settles by the d100 roll (`FAULT`) and the screen shows a notice. | DONE    | MG:scope |

GRD-055 is DROPPED because D-061 removed the per-game ledgers. A changed golden hash needs no extra row: the PR diff and the commit message say why.

## Comment policy (applies to new and changed code)

Self-documenting code is the first choice. Names, types, and small functions must carry the meaning.

A comment is allowed only when it gives a reason that the code cannot show:

- a unit or a range that a type cannot express,
- a rule that is not obvious (for example, why a tick snaps to zero),
- a quirk of a platform, such as iOS storage,
- a safety rule, such as "do not save before hydration".

A comment is not allowed when it:

- repeats what the code does,
- tells the history of a change ("now", "added", "fixed", "new"),
- keeps old code,
- holds a `TODO`, `FIXME`, or `XXX`. Open an issue instead.

More rules:

- A stale comment is a bug. When you change code, change or delete its comment.
- A `/** */` block belongs on an exported engine function only when the name and types do not show the unit or the rule.
- Do not mass-delete old comments. Delete a comment when you change the code next to it.
- A test name must say the behavior. A test needs no comment.
- A comment can name a requirement ID when that ID explains a non-obvious rule.

The policy comes from the owner's wish for code that explains itself (D-020). Humans and AI agents both read the code, so a wrong comment misleads both.
