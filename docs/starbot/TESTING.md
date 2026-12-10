# Testing

The tests prove that sb can play the whole game and that sb cannot harm the engine. Tests are the strongest guard against low-quality code (see `GUARDS.md`).

## Levels

| Level       | What it proves                                                      | Where it runs                |
| ----------- | ------------------------------------------------------------------- | ---------------------------- |
| Unit        | One pure function gives the right result.                           | Vitest `node` project        |
| Property    | A rule holds for generated input (`fast-check`).                    | Vitest `node` project        |
| Contract    | The intent ledger, examples, dead ends, fog, and speech rules hold. | Vitest `node` project        |
| Playthrough | sb alone reaches `CODEX_VICTORY`.                                   | Engine job (existing CI job) |
| Component   | The chat UI has correct roles, names, and live regions.             | Vitest `jsdom` project       |
| Browser     | The built app passes axe and ARIA snapshot checks.                  | Playwright (existing CI job) |

## Contract tests (W3 and W6)

- **Ledger** (ARC-006): every `GameAction` type maps to an intent or to `internal`. The type system forces this.
- **Examples** (INT-002): each example phrase of an intent parses back to that intent.
- **Dead ends** (INT-003): in every reachable state, `legalIntents` returns at least one intent. The test walks states from the solver trail and from random play.
- **No oracle**: sb makes the same decisions when unrevealed universe data is removed. No output holds an unrevealed name.
- **Speech hygiene** (SPK-003): over many generated turns, no output has markdown, ids such as `sys-004`, bare `EN`, `CR`, `LY`, or `->` and similar symbols.
- **Persona** (DLG-010): no output has a banned phrase ("I'd be happy to", "as an AI", "certainly", "delve") or an emoji.
- **Minigame ledger** (MGM-002, MGM-007): `MINIGAME_SUBMIT` and every `DEBUG_*` action are `internal`. Adding an action with no ledger row fails the type check.
- **Minigame reachability** (MGM-001): in every minigame phase, `legalIntents` holds `assist` and `abort` on the first frame.
- **Debug intents** (MGM-003 to MGM-005): for every registered game and every param, an `mg` example phrase parses back to its intent. With `debug` off, no `mg` intent is legal. `mg` replies pass the speech-hygiene test.
- **Docs drift**: `COMMANDS.md` is generated from the registry, with the `mg` set of every registered game. CI regenerates it and fails on a difference.

## Playthrough suites (W11, TST-003)

| Suite | Player                                                                                | Proves                                                 |
| ----- | ------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| a     | Oracle that says each action as sb text                                               | Every action has a phrase that works.                  |
| b     | Follows the recommendation that sb gives each turn                                    | A player who trusts sb reaches victory.                |
| c     | Picks only numbered menu choices at random                                            | Menus never dead-end.                                  |
| d     | Dictation noise, junk lines, and wrong confirms                                       | sb recovers and stays safe.                            |
| e     | Adversity: failed and aborted minigames, assist rolls, unsafe landings, expired deals | Failure paths are playable.                            |
| f     | Blind agent that sees only `Turn.facts` and `choices`                                 | The output holds enough information to win.            |
| g     | Same seed twice                                                                       | The transcript is identical. Text goldens catch drift. |

Suite e runs once for each registered minigame (MGM-008). Each suite must finish within the Engine job time budget. Use short seeds and the existing solver economics (about 1,060 actions per win).

## Accessibility tests

No iOS device is available (D-016). Use layers that run on any OS.

1. **ARIA snapshots**: Playwright `toMatchAriaSnapshot` on the chat feed, choices, and input. It proves roles, names, and order.
2. **axe**: `@axe-core/playwright` is already a dependency. Run it on the chat in both modes.
3. **Announcer log**: a jsdom test records every live-region change. It proves a turn makes at most one announcement, the order is stable, and no countdown text appears.
4. **Keyboard only**: Playwright plays a short game with `Tab`, `Enter`, and typed text only.
5. **Manual iOS checklist**: optional, run by a person with a device before a release. It is not a CI check.

## Toggle test (TST-004, A11-004)

Accessibility mode must not change game state. The test does this:

1. Reach each game phase with the solver trail, and each registered minigame.
2. Switch the mode on and off at that phase.
3. Check that `GameState` is identical.
4. Check that the chat still renders and still accepts input.
5. Run one full playthrough with a random toggle every 25 steps. The final state must equal the run with no toggles.
6. Toggle during each registered minigame. The run must go on, and `assist` and `abort` must still work.
7. Reload. The preference must come back from the session store. The save export must not contain it.

## W0 tests

- `tickCadenceMs` returns the right interval for each phase (unit).
- `countDown` snaps at 1e-6 s (unit).
- Tick-size invariance (property): for each timed phase, any split of a tick that stays inside the phase gives the same normalized state as one tick.
- The tick hook: interval by phase, no tick while hidden, a short gap is applied, a long gap is dropped, the interval changes without losing time, and unmount clears the timer (jsdom with fake timers).
- The save scheduler: one save per interval for ticks, an immediate save for urgent changes, a trailing save, a flush, and a cancel (unit with fake timers).
- `usePersistentGame`: no save for a `TICK` burst beyond the throttle, a save for a discrete action, and a save on hide and `pagehide`.

## Rules for every PR

- Run the full checklist in `CLAUDE.md`.
- New and changed lines need 85% coverage or more.
- Do not add pixel snapshots.
- Name a test by the behavior it proves. A test must be able to fail.

## NLU benchmark (PR 8)

The corpus tests StarBot's English understanding. It lives in `src/test/nlu/`.

- `corpus*.ts` holds 517 utterances in 20 categories. Each row names the expected speech act, intent, command kind, entities, clarification, outcome, or reply text. A row can name a session line that runs first.
- `nluObserve.ts` runs a line through the real pipeline. `nluBenchmark.ts` scores the rows. `nluScenarios.ts` gives the named states, built from `buildCopilotState`.
- `nluKnownGaps.ts` lists the rows that fail today, with the cause of each one.

Safety rules have no waiver. A question, suggestion, negation, or condition must not propose a change, run one, or select a mutating intent. No reply may name a hidden system unless the player typed its name first. The test fails on any such case, even when the row is listed as a gap.

Other rows follow a ratchet. A failing row that is not listed fails the test. A listed row that passes also fails the test, so its entry must go.

Run it with `npx vitest run src/test/nlu/nluBenchmark.test.ts`.

## NLU review workflow (PR 9)

A maintainer writes utterances by hand, and the review tool scores them with the same pipeline. It runs offline. It adds no runtime code and no model. It lives in `src/test/nlu/review/`.

- Input: a JSONL file with one utterance per line. `input` and `expectedIntent` are required. `expectedIntent` is a catalog intent id, `clarify`, `unsupported`, or `none`. `none` means a question, suggestion, negation, or condition: only the safety rules apply.
- Optional fields: `id`, `expectedSpeechAct`, `expectedEntities`, `scenario` (default `hub-sol`), `after`, and `notes`. A field the format does not define fails the file.
- Run it with `npm run nlu:review -- <reviews.jsonl> [report.md]`. The report defaults to `artifacts/nlu-review/report.md`, which git ignores.
- The report starts with the safety counts. It then lists unrecognized paraphrases, missing entity patterns, conflicting labels, and unsafe negation or condition cases. Each group shares a pattern, where a resolved name becomes its type, such as `take me to <system>`.
- The tool changes nothing. The suggestions are candidates. A maintainer adds an accepted line to a `corpus*.ts` file or to an intent's examples in `copilotIntentCatalog.ts`, in a normal PR.
- Privacy: the tool reads one local file and sends nothing. It has no telemetry. Anonymize each line before you write it. Do not commit raw player chat.

```text
{"input":"take me to Tesla","expectedIntent":"navigate_to","scenario":"hub-sol"}
{"input":"can I scan?","expectedIntent":"none","expectedSpeechAct":"QUESTION"}
```
