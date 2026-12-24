# PyBotIDE breakpoints and stepping: plan

> **Status:** planned, not built. This file and the runbooks under `docs/pybot/breakpoints/` are the whole deliverable of the planning PR.
>
> **Owner decisions (2026-12-23):** build **Tier B**; the editor is **read-only while paused**; breakpoints are **kept for this visit only** (no save to the script library); the planning lands as a **plan-only PR**. All implementation runs on Haiku 5.5 (PB-159).

## 1. What the player gets

Open a script in PyBotIDE, click a line number (or press **F9**) to put a breakpoint on it, then press **Debug**. The script runs against the test game and stops just before that line. The workbench then shows what the script holds at that moment:

- **Call stack**, with the line each call is at. Pick a call to see its **Locals** and its line in the editor.
- **Globals** of the script.
- **Memory** as the script has changed it so far (marked _Paused, not saved_), with the keys that changed.
- **Limits used so far**: instructions, call depth, allocations, memory bytes.
- **Console** lines printed so far, **Debug calls so far** (`watch`, `dump_memory`, `breakpoint`) and the **Breakpoints** list.
- **What the script sees** and **Engine truth**, frozen and marked so. This is the engine state at the breakpoint: the engine cannot change while a script runs, because the command a script returns is planned only after `main()` ends.

Controls above the editor: **Debug**, **Step Into** (also starts a session on the first line of `main()`), then while paused **Continue**, **Step Into**, **Step Over**, **Step Out**, **Step Back**, **Stop**. A `breakpoint()` call from `pybot.v1.debug` pauses too. In the live game nothing changes: `breakpoint()` stays a safe no-op and marked lines are ignored (locked decision 1 in [PLAN.md](PLAN.md)).

## 2. What already existed

PR #404 built the VM half: `debugMode: 'ide'`, `breakpoint()` pausing, `step_into`/`step_over`, `stopAfterSteps`, `skipBreakpoints`, and a `DebugPause` with frames and locals (`src/pybot/vm/debugOps.ts`, `src/pybot/vm/debugTypes.ts`). Nothing in the IDE used it. This plan adds line breakpoints and a richer pause to the VM, a pure debug session in the IDE, the editor markers, and the panes.

## 3. How it works

The VM is a pure function. A pause ends the run, and nothing can resume it. Rewriting the VM to suspend would be large and risky. Instead the IDE **replays**: each move runs `main()` again from the start, with the same game state, memory and random numbers, and a target that says where to stop. Runs are deterministic and capped (10,000 instructions for a ship script), so a replay is cheap: about 2 to 7 ms measured in the prototype, in the worst case it was tried on (a 3,000-iteration loop). Replay also gives **Step Back** for free.

```mermaid
flowchart TD
  A[Debug or Step Into] --> B[startDebug: check source]
  B -->|Check errors| X[Console shows the Check error; no session]
  B --> C[replay main with target]
  C -->|ran to the end| F[Console shows the Trial result; no session]
  C -->|paused| D[session: view, targets history, selected frame]
  D --> E{user move}
  E -->|Continue / Into / Over / Out| G[nextTarget from the pause]
  G --> C
  E -->|Step Back| H[replay the previous target]
  H --> D
  E -->|Stop, tab change, new game| I[session closed]
```

```mermaid
stateDiagram-v2
  [*] --> Editing
  Editing --> Paused: Debug or Step Into stops
  Editing --> Editing: Debug ends without a stop (result in Console)
  Paused --> Paused: Continue, Step, Step Back, pick a frame
  Paused --> Editing: Stop, run ends, tab or game change
  note right of Paused: editor read-only, Trial run and Step off, breakpoints locked
```

### The stepping rule (checked against the real VM)

A pause records `stepCount` (statements run so far), `breakpointsHit` and a `reason`. The next target is a function of those:

| Reason of the stop | Meaning                                                                | Next `stopAfterSteps` |
| ------------------ | ---------------------------------------------------------------------- | --------------------- |
| `step` or `line`   | stopped before a statement ran                                         | `stepCount + 1`       |
| `breakpoint`       | stopped inside a `breakpoint()` call; its statement is already counted | `stepCount`           |

| Move      | `stepMode`                                 | `stepOverDepth`                | `skipBreakpoints` |
| --------- | ------------------------------------------ | ------------------------------ | ----------------- |
| Continue  | `run`                                      | none                           | `breakpointsHit`  |
| Step Into | `step_into`                                | none                           | `breakpointsHit`  |
| Step Over | `step_over`                                | frames now                     | `breakpointsHit`  |
| Step Out  | `step_over`                                | frames now minus 1, at least 0 | `breakpointsHit`  |
| Step Back | the target that produced the previous stop |                                |                   |

A marked line counts as a breakpoint hit **before** the step check, so a stop that a step lands on a marked line is counted and Continue does not stop there twice. One case needs a rule of its own: when the user steps onto a `breakpoint()` line, the next replay would stop at the call on the same line. `moveDebug` detects that (the new stop is a `breakpoint` stop on the same line and depth as a `step` or `line` stop) and replays once more with one more skipped hit.

## 4. The pull requests

Five PRs, one after the other, each merged into `main` before the next starts. Each has a runbook that contains the exact code (the files were built and gated in a prototype, then split by PR) and the checks to run.

| PR  | Runbook                                      | Adds                                                                                                             | Branch                            |
| --- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| 1   | [PR1-vm.md](breakpoints/PR1-vm.md)           | VM line breakpoints, richer `DebugPause` (`breakpointsHit`, `globals`), long values cut at 200 characters        | `pybot/ide-breakpoints-1-vm`      |
| 2   | [PR2-session.md](breakpoints/PR2-session.md) | Pure debug session (`sim/debugSession.ts`), the IDE state and commands (`state/debugState.ts`), `runAndPlanFrom` | `pybot/ide-breakpoints-2-session` |
| 3   | [PR3-editor.md](breakpoints/PR3-editor.md)   | Editor breakpoints and paused-line tint (`editor/debugExtensions.ts`)                                            | `pybot/ide-breakpoints-3-editor`  |
| 4   | [PR4-ui.md](breakpoints/PR4-ui.md)           | Debug controls, Debugger pane, Memory and Console while paused, pane help, IDE docs                              | `pybot/ide-breakpoints-4-ui`      |
| 5   | [PR5-browser.md](breakpoints/PR5-browser.md) | Playwright journey and an accessibility scan while paused                                                        | `pybot/ide-breakpoints-5-browser` |

Every implementing prompt starts with [RULES.md](breakpoints/RULES.md).

## 5. Estimate

| Way of building                               | Effort                                                   | Notes                                                                                              |
| --------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| From scratch, no reference code               | 4 to 5 working days                                      | the earlier estimate for Tier B                                                                    |
| From these runbooks (copy, gate, open the PR) | about 7 to 9 agent-hours, about 1.5 working days elapsed | five sequential PRs, each waits for CI and merge; plus or minus 50% for Haiku retries and CI waits |

The lower figure is possible because the whole of Tier B was built once and gated before these runbooks were written.

### What was verified before writing this

The prototype was split into the five PRs and each PR was checked **on its own, on top of the previous ones**, from a clean `origin/main` tree.

| After PR | `npm run check:fast` | Tests                                                                        |
| -------- | -------------------- | ---------------------------------------------------------------------------- |
| 1        | 7 of 7 PASS          | `src/pybot`: 3,189 passed                                                    |
| 2        | 7 of 7 PASS          | `src/pybot-ide` and `src/pybot/host`: 370 passed                             |
| 3        | 7 of 7 PASS          | `src/pybot-ide`: 224 passed                                                  |
| 4        | 7 of 7 PASS          | `src/pybot-ide` and `docsContract`: 257 passed; IDE browser tests: 15 passed |
| 5        | 7 of 7 PASS          | `debugger.spec.ts`: 3 passed (Chromium)                                      |

Also run on the finished tree: the PyBot guards (`scripts/guards/run.mjs`, including the PyBot quality ratchet and scope guard), `npm run pybot:docs:check`, and the whole PyBot unit set (3,249 passed). `npm run verify` on the finished tree: see section 9.

## 6. Pull Request Explanation (pseudocode)

```text
startDebug(inputs, how):
    target = how == 'run' ? {run, skip 0} : {step_into, stopAfterSteps 0, skip 0}
    return settle(inputs, history=[], target, echoOf=null)

settle(inputs, history, target, echoOf):
    found = replay(inputs, target)                    # check, run main() in 'ide' mode with target
    if found is not a pause: return found             # check error, or the run finished
    if echoOf and isEchoOfStop(echoOf, found.pause):  # stepped onto a breakpoint() line
        return settle(inputs, history, target with skip+1, null)
    return paused session {inputs, history+[target], view, frameIndex = innermost}

moveDebug(session, move):
    return settle(session.inputs, session.targets, nextTarget(session.view.pause, move), session.view.pause)

stepBack(session):
    previous = second to last of session.targets
    return previous ? settle(inputs, targets minus last two, previous, null) : session

VM, before each statement of a def in 'ide' mode:
    marked = line in breakLines
    if marked: breakpointsHit += 1
    if marked and breakpointsHit > skipBreakpoints: pause(reason 'line')
    if stepping says stop: pause(reason 'step')
    else run the statement
```

## 7. Risks and gaps

- **Debug is a Trial-style run.** It uses the current test game and never ticks the clock, so a script that is not due until later in game time still runs when you press Debug. Debugging a real **Step** (tick until the script is due, then commit) is Tier C and is deferred.
- **Lines that cannot pause.** A breakpoint pauses only on a statement inside a `def`. `else:` lines, blank lines, comments and module-level code never pause. The Breakpoints list says so ("will not pause: it is not a statement inside a def"); the editor still tints the line.
- **Marks are tinted lines, not gutter dots.** A CodeMirror gutter marker needs a `class`, and the PyBot lint profile bans classes. The tinted bar needs no exception. A dot would need an owner-approved `guards/` or `lint/` PR.
- **The editor remounts on every stop and frame pick.** That is how the paused-line tint is pushed into CodeMirror without an effect (effects are banned). The editor is read-only then, so only scroll position and undo history are lost, and the tinted line is scrolled into view.
- **No global shortcuts for stepping.** F10 and F11 on the whole page would need a document-level listener, which is an effect. Only **F9** exists, inside the editor. Buttons are the way to step.
- **The Step button name.** Playwright matches button names by substring, so the old `Step` button is now ambiguous with `Step Into`. PR 4 changes the two existing lookups in `tests/pybot/ide/simulation.spec.ts` to `exact: true`. Any other test that looks up `Step` the same way will need the same fix.
- **Existing environment failures, not caused by this work.** `tests/pybot/ide/deployedPath.spec.ts` fails on Windows with `spawnSync npm ENOENT` before and after. `npm run pybot-ide:typecheck` reports `toBeInTheDocument` errors in test files this plan does not touch.
- **Mobile bundle.** `src/pybot/vm` ships in the game. PR 1 adds one array lookup per statement, and only when `debugMode` is `'ide'`. PR 1's runbook runs `npm run build` and `npm run check:bundle` once to confirm.
- **Docs gaps.** `docs/pybot/DECISIONS.md`, `QUALITY.md`, `SAFETY.md` and `TESTING.md` are named in the code guards but are not in this tree. This plan does not create them.

## 8. Deferred (Tier C and others)

Debugging a real Step; expandable list and dict values in Locals; conditional breakpoints; watch expressions; breakpoints saved with the script; gutter dots; page-wide stepping shortcuts; pausing at module level.

## 9. Full verification of the finished tree

`npm run verify` was run once on the finished prototype tree (all five PRs applied), against `origin/main`, on 2026-12-23. Result: **PASS, 9 gates passed, 0 failed, 0 skipped** (lint, format, typecheck, knip, knip:prod, depcruise, guards, the full test suite with coverage, and the diff-coverage gate of 85%). Each runbook still asks its implementer to run `npm run verify` once on its own PR, because a PR is gated on its own tree.
