# PR 2: The debug session and its IDE state

Part of [BREAKPOINTS.md](../BREAKPOINTS.md). Read [RULES.md](RULES.md) first; it applies to every step below.

## Prompt to paste

```text
You are building PR 2 of docs/pybot/BREAKPOINTS.md on Haiku 5.5.
1. Read docs/pybot/breakpoints/RULES.md completely, then this whole runbook, before you change anything.
2. Carry out the steps below in order. Copy the code exactly (the copy rule in RULES.md section 1).
3. Run the checks where the steps say to, and compare the numbers with the ones written here.
4. Stop and report at the first STOP condition in RULES.md section 6.
5. Finish with RULES.md section 5. Open a Draft PR and arm auto-merge. Do not start another PR.
```

## Facts

|             |                                                                                                                                                                                                                                           |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Branch      | `pybot/ide-breakpoints-2-session`                                                                                                                                                                                                         |
| Starts from | `origin/main`                                                                                                                                                                                                                             |
| Files       | `src/pybot/host/runAndPlan.ts`, `src/pybot-ide/sim/session.ts`, `state/ideState.ts`, `state/ideCommands.ts`, `state/simCommands.ts` (edit); `sim/debugSession.ts`, `state/debugState.ts`, `state/dialogState.ts` and two test files (new) |

## Step 0. Prepare

Before anything else, confirm PR 1 is merged into `main`:

```bash
git fetch origin
git grep -n "breakpointsHit" origin/main -- src/pybot/vm/debugTypes.ts
```

That command must print at least one line. If it prints nothing, STOP: PR 1 has not merged yet.

```bash
git checkout -b pybot/ide-breakpoints-2-session origin/main
```

If `node_modules` is missing, run `npm ci`.

## Steps 1 to 10. Write the code

Create and edit the files in this order; the order matters only because later files import earlier ones.

**Step 1. Edit `src/pybot/host/runAndPlan.ts`.** Make exactly the changes in this diff. Lines starting with `-` go, lines starting with `+` are added, lines starting with a space are context that must already be in the file.

```diff
--- a/src/pybot/host/runAndPlan.ts
+++ b/src/pybot/host/runAndPlan.ts
@@ -1,7 +1,8 @@
 import type { CheckedProgram } from '../check/check';
 import type { RandomState } from '../vm/random/mersenne';
 import { errorAt, type PyError } from '../vm/errors';
-import { runProgram, type RunReport } from '../vm/run';
+import type { VmOptions } from '../vm/debugTypes';
+import { runProgramWithOptions, type RunReport } from '../vm/run';
 import type { Value } from '../vm/values';
 import { hostOf, type HostInput } from './hostScope';
 import { planCommand, type PlanContext } from './planCommand';
@@ -9,6 +10,13 @@

 /** Everything one planned run needs: the host's view of the game, and the two rules the composition root injects. */
 export type PlannedRunInput = HostInput & Pick<PlanContext, 'changesGame' | 'callable'>;
+
+/** What a run starts from: its memory and generator, and optionally the VM's debugger options. */
+export interface PlannedStart {
+  readonly memory: Value;
+  readonly random: RandomState;
+  readonly options?: VmOptions;
+}

 export interface PlannedRun {
   /** The run as the VM left it. A refused command is a fault: its memory and generator are the ones the run started with. */
@@ -28,7 +36,22 @@
   memory: Value,
   random: RandomState
 ): PlannedRun {
-  const report = runProgram(program, random, memory, hostOf(input, input));
+  return runAndPlanFrom(program, input, { memory, random });
+}
+
+/** `runAndPlan` with the VM's options too; a run the debugger pauses plans nothing and returns its report. */
+export function runAndPlanFrom(
+  program: CheckedProgram,
+  input: PlannedRunInput,
+  start: PlannedStart
+): PlannedRun {
+  const { memory, random, options } = start;
+  const report = runProgramWithOptions(program, {
+    random,
+    memory,
+    host: hostOf(input, input),
+    options,
+  });
   const { outcome } = report;
   if (outcome.status !== 'returned' || outcome.value.type !== 'command') {
     return { report, actions: [] };
```

**Step 2. Edit `src/pybot-ide/sim/session.ts`.** Make exactly the changes in this diff. Lines starting with `-` go, lines starting with `+` are added, lines starting with a space are context that must already be in the file.

```diff
--- a/src/pybot-ide/sim/session.ts
+++ b/src/pybot-ide/sim/session.ts
@@ -20,7 +20,7 @@
   type StepResult,
 } from '@/pybot/runner';
 import type { PyError } from '@/pybot/vm/errors';
-import type { Usage } from '@/pybot/vm/run';
+import type { RunReport, Usage } from '@/pybot/vm/run';
 import type { Value } from '@/pybot/vm/values';
 import type { LogTransition } from '@/components/elements/logRows';
 import { MAX_LAST_COMMANDS } from './faultDump';
@@ -86,18 +86,23 @@
   memoryKeys: memoryKeySizes(memory),
 });

-export function runTrial(source: string, state: GameState, pybot: PyBotState): TrialOutcome {
-  const checked = checkSource(source);
-  if (!checked.ok) return { status: 'check-error', diagnostics: checked.diagnostics };
-  const startMemory = jsonToValue(pybot.memory);
-  const input: PlannedRunInput = {
+export type RanTrial = Exclude<TrialOutcome, { readonly status: 'check-error' }>;
+
+export function trialInputOf(state: GameState, pybot: PyBotState): PlannedRunInput {
+  return {
     observation: observeIdeState(state),
     runner: { offlineSeconds: pybot.offlineSeconds, runCount: pybot.counters.runs },
     map: knownMapOf(state),
     changesGame: (actions) => actions.reduce((acc, a) => gameReducer(acc, a), state) !== state,
     callable: () => true,
   };
-  const { report, actions } = runAndPlan(checked.program, input, startMemory, pybot.rng);
+}
+
+export function ranTrial(
+  report: RunReport,
+  actions: readonly PlannedAction[],
+  startMemory: Value
+): RanTrial {
   const fault =
     report.outcome.status === 'raised' ? faultFromError(report.outcome.error, startMemory) : null;
   const cmd =
@@ -113,6 +118,19 @@
     consoleLines: report.console,
     fault,
   };
+}
+
+export function runTrial(source: string, state: GameState, pybot: PyBotState): TrialOutcome {
+  const checked = checkSource(source);
+  if (!checked.ok) return { status: 'check-error', diagnostics: checked.diagnostics };
+  const startMemory = jsonToValue(pybot.memory);
+  const { report, actions } = runAndPlan(
+    checked.program,
+    trialInputOf(state, pybot),
+    startMemory,
+    pybot.rng
+  );
+  return ranTrial(report, actions, startMemory);
 }

 function tickOnce(start: LoggedState): LoggedState {
```

**Step 3. Create `src/pybot-ide/sim/debugSession.ts`** with exactly this content (the whole file).

```ts
import type { GameState } from '@/engine/gameStateMachine.types';
import type { Statement } from '@/pybot/ast/nodes';
import { checkSource, type CheckedProgram } from '@/pybot/check/check';
import { sortedBy } from '@/pybot/check/order';
import type { Diagnostic } from '@/pybot/check/diagnostic';
import { runAndPlanFrom } from '@/pybot/host/runAndPlan';
import {
  canonicalJson,
  jsonToValue,
  valueToJson,
  type JsonObject,
  type PyBotState,
} from '@/pybot/runner';
import type { DebugEvent, DebugPause, StepMode, VmOptions } from '@/pybot/vm/debugTypes';
import type { Usage } from '@/pybot/vm/run';
import { ranTrial, trialInputOf, type RanTrial } from './session';

/** How one replay of `main()` is told to stop; the whole of a pause is a function of the inputs and a target. */
export interface DebugTarget {
  readonly stepMode: StepMode;
  readonly stopAfterSteps?: number;
  readonly stepOverDepth?: number;
  readonly skipBreakpoints: number;
}

export type DebugMove = 'continue' | 'into' | 'over' | 'out';

/** Everything a replay reads. None of it changes while a session is open, so every replay agrees. */
export interface DebugInputs {
  readonly source: string;
  readonly state: GameState;
  readonly pybot: PyBotState;
  readonly breakLines: readonly number[];
}

/** What the VM held at one stop. `memory` is not committed: a later fault in the same run rolls it back. */
export interface PausedView {
  readonly pause: DebugPause;
  readonly memory: JsonObject;
  readonly changedKeys: readonly string[];
  readonly usage: Usage;
  readonly consoleLines: readonly string[];
  readonly events: readonly DebugEvent[];
}

export interface DebugSession {
  readonly inputs: DebugInputs;
  /** Every target used so far, oldest first; the last one produced `view`. Step Back replays the one before it. */
  readonly targets: readonly DebugTarget[];
  readonly view: PausedView;
  /** Index into `view.pause.frames` whose line and locals the panes show; the innermost frame at each stop. */
  readonly frameIndex: number;
  /** The lines of the script where a breakpoint can pause: statements inside a def. */
  readonly breakableLines: readonly number[];
}

export type DebugResult =
  | { readonly kind: 'check-error'; readonly diagnostics: readonly Diagnostic[] }
  | { readonly kind: 'finished'; readonly trial: RanTrial }
  | { readonly kind: 'paused'; readonly session: DebugSession };

type Replay =
  | { readonly kind: 'check-error'; readonly diagnostics: readonly Diagnostic[] }
  | { readonly kind: 'finished'; readonly trial: RanTrial }
  | {
      readonly kind: 'paused';
      readonly view: PausedView;
      readonly breakableLines: readonly number[];
    };

const RUN_TARGET: DebugTarget = Object.freeze({ stepMode: 'run', skipBreakpoints: 0 });
const INTO_START_TARGET: DebugTarget = Object.freeze({
  stepMode: 'step_into',
  stopAfterSteps: 0,
  skipBreakpoints: 0,
});

const compareNumbers = (first: number, second: number): number => first - second;
const compareText = (first: string, second: string): number =>
  first < second ? -1 : Number(first > second);

function linesIn(body: readonly Statement[], insideDef: boolean): readonly number[] {
  return body.flatMap((statement): readonly number[] => {
    const own = insideDef ? [statement.span.line] : [];
    if (statement.kind === 'FunctionDef') {
      return [...own, ...linesIn(statement.body, true)];
    }
    if (statement.kind === 'If' || statement.kind === 'While' || statement.kind === 'For') {
      return [
        ...own,
        ...linesIn(statement.body, insideDef),
        ...linesIn(statement.orelse, insideDef),
      ];
    }
    return own;
  });
}

/** The sorted lines on which a statement of a def starts: the only lines a breakpoint can pause on. */
export function breakableLines(program: CheckedProgram): readonly number[] {
  return sortedBy([...new Set(linesIn(program.module.body, false))], compareNumbers);
}

function changedKeys(before: JsonObject, now: JsonObject): readonly string[] {
  const keys = [...new Set([...Object.keys(before), ...Object.keys(now)])];
  const differs = (key: string): boolean =>
    canonicalJson(before[key] ?? null) !== canonicalJson(now[key] ?? null) ||
    Object.keys(before).includes(key) !== Object.keys(now).includes(key);
  return sortedBy(keys.filter(differs), compareText);
}

function replay(inputs: DebugInputs, target: DebugTarget): Replay {
  const checked = checkSource(inputs.source);
  if (!checked.ok) return { kind: 'check-error', diagnostics: checked.diagnostics };
  const startMemory = jsonToValue(inputs.pybot.memory);
  const options: VmOptions = { debugMode: 'ide', breakLines: inputs.breakLines, ...target };
  const { report, actions } = runAndPlanFrom(
    checked.program,
    trialInputOf(inputs.state, inputs.pybot),
    { memory: startMemory, random: inputs.pybot.rng, options }
  );
  if (report.outcome.status !== 'paused') {
    return { kind: 'finished', trial: ranTrial(report, actions, startMemory) };
  }
  const memory = valueToJson(report.memory);
  return {
    kind: 'paused',
    breakableLines: breakableLines(checked.program),
    view: {
      pause: report.outcome.pause,
      memory,
      changedKeys: changedKeys(inputs.pybot.memory, memory),
      usage: report.usage,
      consoleLines: report.console,
      events: report.debugEvents,
    },
  };
}

function nextTarget(pause: DebugPause, move: DebugMove): DebugTarget {
  const skipBreakpoints = pause.breakpointsHit;
  const stopAfterSteps = pause.reason === 'breakpoint' ? pause.stepCount : pause.stepCount + 1;
  const depth = pause.frames.length;
  if (move === 'continue') return { stepMode: 'run', skipBreakpoints };
  if (move === 'into') return { stepMode: 'step_into', stopAfterSteps, skipBreakpoints };
  const stepOverDepth = move === 'over' ? depth : Math.max(depth - 1, 0);
  return { stepMode: 'step_over', stopAfterSteps, stepOverDepth, skipBreakpoints };
}

function isEchoOfStop(current: DebugPause, next: DebugPause): boolean {
  return (
    current.reason !== 'breakpoint' &&
    next.reason === 'breakpoint' &&
    next.line === current.line &&
    next.frames.length === current.frames.length
  );
}

function sessionOf(
  inputs: DebugInputs,
  targets: readonly DebugTarget[],
  found: Extract<Replay, { readonly kind: 'paused' }>
): DebugResult {
  return {
    kind: 'paused',
    session: {
      inputs,
      targets,
      view: found.view,
      frameIndex: Math.max(found.view.pause.frames.length - 1, 0),
      breakableLines: found.breakableLines,
    },
  };
}

function settle(
  inputs: DebugInputs,
  history: readonly DebugTarget[],
  target: DebugTarget,
  echoOf: DebugPause | null
): DebugResult {
  const found = replay(inputs, target);
  if (found.kind !== 'paused') return found;
  if (echoOf !== null && isEchoOfStop(echoOf, found.view.pause)) {
    return settle(
      inputs,
      history,
      { ...target, skipBreakpoints: target.skipBreakpoints + 1 },
      null
    );
  }
  return sessionOf(inputs, [...history, target], found);
}

/** Starts a session: `run` stops at the first breakpoint, `into` at the first statement of `main()`. */
export function startDebug(inputs: DebugInputs, how: 'run' | 'into'): DebugResult {
  return settle(inputs, [], how === 'run' ? RUN_TARGET : INTO_START_TARGET, null);
}

/** Continue or step from the current stop. A stop on a `breakpoint()` call the user just stepped onto is not repeated. */
export function moveDebug(session: DebugSession, move: DebugMove): DebugResult {
  const { pause } = session.view;
  return settle(session.inputs, session.targets, nextTarget(pause, move), pause);
}

/** Replays the previous stop. At the first stop it keeps the session as it is. */
export function stepBack(session: DebugSession): DebugResult {
  const previous = session.targets.at(-2);
  if (previous === undefined) return { kind: 'paused', session };
  return settle(session.inputs, session.targets.slice(0, -2), previous, null);
}

export function selectFrame(session: DebugSession, index: number): DebugSession {
  const last = session.view.pause.frames.length - 1;
  return { ...session, frameIndex: Math.min(Math.max(index, 0), Math.max(last, 0)) };
}
```

**Step 4. Create `src/pybot-ide/state/dialogState.ts`** with exactly this content (the whole file).

```ts
import type { IdeDialog } from './dialogTypes';
import type { LibraryScript } from './scriptEntries';

/** The part of the IDE state that dialogs read and change. */
export interface DialogFields {
  readonly scripts: readonly LibraryScript[];
  readonly activeId: string;
  readonly dialog: IdeDialog | null;
  readonly notices: readonly string[];
}

export type DialogAction =
  | { readonly type: 'dialogOpened'; readonly kind: 'rename' | 'import' | 'forkSave' }
  | { readonly type: 'renameDrafted'; readonly draft: string }
  | { readonly type: 'importProblem'; readonly message: string }
  | { readonly type: 'forkSaveProblem'; readonly message: string }
  | { readonly type: 'dialogClosed' };

function openDialog<S extends DialogFields>(state: S, kind: 'rename' | 'import' | 'forkSave'): S {
  const dialog: IdeDialog =
    kind === 'rename'
      ? {
          kind: 'rename',
          draft:
            state.scripts.find((entry) => entry.record.id === state.activeId)?.record.name ?? '',
        }
      : { kind, problem: null };
  return { ...state, dialog };
}

function dialogProblem<S extends DialogFields>(
  state: S,
  kind: 'import' | 'forkSave',
  message: string
): S {
  return state.dialog?.kind === kind
    ? { ...state, dialog: { kind, problem: message } }
    : { ...state, notices: [...state.notices, message] };
}

export function applyDialogAction<S extends DialogFields>(state: S, action: DialogAction): S {
  if (action.type === 'dialogOpened') return openDialog(state, action.kind);
  if (action.type === 'dialogClosed') return { ...state, dialog: null };
  if (action.type === 'importProblem') return dialogProblem(state, 'import', action.message);
  if (action.type === 'forkSaveProblem') return dialogProblem(state, 'forkSave', action.message);
  return state.dialog?.kind === 'rename'
    ? { ...state, dialog: { kind: 'rename', draft: action.draft } }
    : state;
}
```

**Step 5. Create `src/pybot-ide/state/debugState.ts`** with exactly this content (the whole file).

```ts
import { selectFrame, type DebugResult, type DebugSession } from '../sim/debugSession';
import type { RunSummary, TrialOutcome } from '../sim/session';
import { trialSummary } from './runState';

/** The part of the IDE state that the debugger reads and changes. */
export interface DebugFields {
  readonly activeId: string;
  readonly breakpoints: Readonly<Record<string, readonly number[]>>;
  readonly debug: DebugSession | null;
  readonly lastTrial: TrialOutcome | null;
  readonly lastRunSummary: RunSummary | null;
  readonly consoleLines: readonly string[];
}

export type DebugAction =
  | { readonly type: 'breakpointsChanged'; readonly lines: readonly number[] }
  | { readonly type: 'debugUpdated'; readonly result: DebugResult }
  | { readonly type: 'debugStopped' }
  | { readonly type: 'frameSelected'; readonly index: number };

const LOCKED_WHILE_PAUSED: readonly string[] = Object.freeze(['edited', 'breakpointsChanged']);
const ENDS_DEBUG: readonly string[] = Object.freeze([
  'selected',
  'tabClosed',
  'added',
  'sessionForked',
  'stepCompleted',
  'trialCompleted',
]);

/** A paused script is read-only: its text and breakpoints must stay what every replay assumed. */
export function isLockedWhilePaused(state: DebugFields, actionType: string): boolean {
  return state.debug !== null && LOCKED_WHILE_PAUSED.includes(actionType);
}

/** Anything that changes the script, the tab or the test game closes the session. */
export function endDebugIfNeeded<S extends DebugFields>(state: S, actionType: string): S {
  return state.debug !== null && ENDS_DEBUG.includes(actionType)
    ? { ...state, debug: null }
    : state;
}

function finishedFields<S extends DebugFields>(state: S, outcome: TrialOutcome): S {
  return {
    ...state,
    debug: null,
    lastTrial: outcome,
    lastRunSummary: trialSummary(outcome),
    consoleLines: outcome.status === 'check-error' ? [] : outcome.consoleLines,
  };
}

function applyResult<S extends DebugFields>(state: S, result: DebugResult): S {
  if (result.kind === 'paused') return { ...state, debug: result.session };
  return finishedFields(
    state,
    result.kind === 'finished'
      ? result.trial
      : { status: 'check-error', diagnostics: result.diagnostics }
  );
}

export function applyDebugAction<S extends DebugFields>(state: S, action: DebugAction): S {
  if (action.type === 'breakpointsChanged') {
    return { ...state, breakpoints: { ...state.breakpoints, [state.activeId]: action.lines } };
  }
  if (action.type === 'debugUpdated') return applyResult(state, action.result);
  if (action.type === 'frameSelected' && state.debug !== null) {
    return { ...state, debug: selectFrame(state.debug, action.index) };
  }
  return { ...state, debug: null };
}
```

**Step 6. Edit `src/pybot-ide/state/ideState.ts`.** Make exactly the changes in this diff. Lines starting with `-` go, lines starting with `+` are added, lines starting with a space are context that must already be in the file.

```diff
--- a/src/pybot-ide/state/ideState.ts
+++ b/src/pybot-ide/state/ideState.ts
@@ -3,6 +3,7 @@
 import { createIdlePyBot, type PyBotState } from '@/pybot/runner';
 import { applyPatch, type ScriptRecord } from '../library/schema';
 import type { OpenedLibrary } from '../library/scriptStore';
+import type { DebugSession } from '../sim/debugSession';
 import {
   createSeedGameState,
   DEFAULT_SEED,
@@ -10,6 +11,13 @@
   type StepSessionResult,
   type TrialOutcome,
 } from '../sim/session';
+import { applyDialogAction, type DialogAction } from './dialogState';
+import {
+  applyDebugAction,
+  endDebugIfNeeded,
+  isLockedWhilePaused,
+  type DebugAction,
+} from './debugState';
 import { stepSummary, trialSummary } from './runState';
 import type { IdeDialog } from './dialogTypes';
 import { entryOf, mapScript, withRecord, type LibraryScript } from './scriptEntries';
@@ -48,6 +56,10 @@
   readonly consoleLines: readonly string[];
   readonly showWhitespace: boolean;
   readonly referenceOpen: boolean;
+  /** Breakpoint lines of each script by id, for this visit only. */
+  readonly breakpoints: Readonly<Record<string, readonly number[]>>;
+  /** The open debugger session while the script is paused; null otherwise. */
+  readonly debug: DebugSession | null;
 }

 export type IdeAction =
@@ -57,12 +69,8 @@
   | { readonly type: 'tabClosed'; readonly id: string; readonly discard: boolean }
   | { readonly type: 'added'; readonly record: ScriptRecord }
   | { readonly type: 'renamed'; readonly id: string; readonly name: string }
-  | { readonly type: 'dialogOpened'; readonly kind: 'rename' | 'import' | 'forkSave' }
   | { readonly type: 'closeTabAsked'; readonly id: string }
-  | { readonly type: 'renameDrafted'; readonly draft: string }
-  | { readonly type: 'importProblem'; readonly message: string }
-  | { readonly type: 'forkSaveProblem'; readonly message: string }
-  | { readonly type: 'dialogClosed' }
+  | DialogAction
   | { readonly type: 'noticed'; readonly message: string }
   | { readonly type: 'noticesCleared' }
   | { readonly type: 'seedDrafted'; readonly draft: string }
@@ -77,7 +85,8 @@
   | { readonly type: 'trialCompleted'; readonly outcome: TrialOutcome }
   | { readonly type: 'stepCompleted'; readonly result: StepSessionResult }
   | { readonly type: 'whitespaceToggled' }
-  | { readonly type: 'referenceToggled' };
+  | { readonly type: 'referenceToggled' }
+  | DebugAction;

 export function createIdeState(library: OpenedLibrary): IdeState {
   const firstId = library.scripts.at(0)?.id;
@@ -103,6 +112,8 @@
     consoleLines: [],
     showWhitespace: false,
     referenceOpen: false,
+    breakpoints: {},
+    debug: null,
   };
 }

@@ -123,20 +134,6 @@
       withRecord(e, applyPatch(e.record, { source }))
     ),
   };
-}
-
-function openDialog(state: IdeState, kind: 'rename' | 'import' | 'forkSave'): IdeState {
-  const dialog: IdeDialog =
-    kind === 'rename'
-      ? { kind: 'rename', draft: activeScript(state)?.record.name ?? '' }
-      : { kind, problem: null };
-  return { ...state, dialog };
-}
-
-function dialogProblem(state: IdeState, kind: 'import' | 'forkSave', message: string): IdeState {
-  return state.dialog?.kind === kind
-    ? { ...state, dialog: { kind, problem: message } }
-    : { ...state, notices: [...state.notices, message] };
 }

 function applyRunAction(
@@ -167,25 +164,6 @@
     consoleLines: action.result.consoleLines,
     gameLog: [...state.gameLog, ...action.result.log].slice(-MAX_GAME_LOG),
   };
-}
-
-function applyDialogAction(
-  state: IdeState,
-  action: Extract<
-    IdeAction,
-    {
-      readonly type:
-        'dialogOpened' | 'renameDrafted' | 'importProblem' | 'forkSaveProblem' | 'dialogClosed';
-    }
-  >
-): IdeState {
-  if (action.type === 'dialogOpened') return openDialog(state, action.kind);
-  if (action.type === 'dialogClosed') return { ...state, dialog: null };
-  if (action.type === 'importProblem') return dialogProblem(state, 'import', action.message);
-  if (action.type === 'forkSaveProblem') return dialogProblem(state, 'forkSave', action.message);
-  return state.dialog?.kind === 'rename'
-    ? { ...state, dialog: { kind: 'rename', draft: action.draft } }
-    : state;
 }

 function forkSession(
@@ -254,8 +232,15 @@
   stepCompleted: (s, a) => (a.type === 'stepCompleted' ? applyRunAction(s, a) : s),
   whitespaceToggled: (s) => ({ ...s, showWhitespace: !s.showWhitespace }),
   referenceToggled: (s) => ({ ...s, referenceOpen: !s.referenceOpen }),
+  breakpointsChanged: (s, a) => (a.type === 'breakpointsChanged' ? applyDebugAction(s, a) : s),
+  debugUpdated: (s, a) => (a.type === 'debugUpdated' ? applyDebugAction(s, a) : s),
+  debugStopped: (s, a) => (a.type === 'debugStopped' ? applyDebugAction(s, a) : s),
+  frameSelected: (s, a) => (a.type === 'frameSelected' ? applyDebugAction(s, a) : s),
 });

 export function ideReducer(state: IdeState, action: IdeAction): IdeState {
-  return REDUCERS[action.type](state, action);
-}
+  return endDebugIfNeeded(
+    isLockedWhilePaused(state, action.type) ? state : REDUCERS[action.type](state, action),
+    action.type
+  );
+}
```

**Step 7. Edit `src/pybot-ide/state/ideCommands.ts`.** Make exactly the changes in this diff. Lines starting with `-` go, lines starting with `+` are added, lines starting with a space are context that must already be in the file.

```diff
--- a/src/pybot-ide/state/ideCommands.ts
+++ b/src/pybot-ide/state/ideCommands.ts
@@ -9,6 +9,7 @@
 } from '../library/scriptFile';
 import { newRecord, type ScriptPatch, type ScriptRecord } from '../library/schema';
 import type { OpenedLibrary, ScriptShell, ScriptStore } from '../library/scriptStore';
+import type { DebugMove } from '../sim/debugSession';
 import { STARTER_SOURCE } from '../samples/starter';
 import { activeScript, nextOrder, type IdeAction, type IdeState } from './ideState';
 import { forkCommands, runCommands } from './simCommands';
@@ -46,6 +47,12 @@
   readonly resetSession: () => void;
   readonly copyFaultDump: () => void;
   readonly copyLog: (text: string) => void;
+  readonly setBreakpoints: (lines: readonly number[]) => void;
+  readonly debugStart: (how: 'run' | 'into') => void;
+  readonly debugMove: (move: DebugMove) => void;
+  readonly debugBack: () => void;
+  readonly debugStop: () => void;
+  readonly selectFrame: (index: number) => void;
   readonly toggleWhitespace: () => void;
   readonly toggleReference: () => void;
 }
```

**Step 8. Edit `src/pybot-ide/state/simCommands.ts`.** Make exactly the changes in this diff. Lines starting with `-` go, lines starting with `+` are added, lines starting with a space are context that must already be in the file.

```diff
--- a/src/pybot-ide/state/simCommands.ts
+++ b/src/pybot-ide/state/simCommands.ts
@@ -1,6 +1,13 @@
 import type { Dispatch } from 'react';
 import { importSave } from '@/lib/persistence';
 import type { ScriptShell } from '../library/scriptStore';
+import {
+  moveDebug,
+  startDebug,
+  stepBack,
+  type DebugInputs,
+  type DebugMove,
+} from '../sim/debugSession';
 import {
   buildFaultDump,
   createSeedGameState,
@@ -40,6 +47,12 @@
   readonly resetSession: () => void;
   readonly copyFaultDump: () => void;
   readonly copyLog: (text: string) => void;
+  readonly setBreakpoints: (lines: readonly number[]) => void;
+  readonly debugStart: (how: 'run' | 'into') => void;
+  readonly debugMove: (move: DebugMove) => void;
+  readonly debugBack: () => void;
+  readonly debugStop: () => void;
+  readonly selectFrame: (index: number) => void;
 }

 function forkJsonText(dispatch: Dispatch<IdeAction>, json: string): void {
@@ -139,10 +152,50 @@
   );
 }

+function debugCommands(
+  { state, dispatch }: SimSession,
+  activeSource: () => string
+): Pick<
+  RunCommands,
+  'setBreakpoints' | 'debugStart' | 'debugMove' | 'debugBack' | 'debugStop' | 'selectFrame'
+> {
+  const inputs = (): DebugInputs => ({
+    source: activeSource(),
+    state: state.gameState,
+    pybot: state.pybot,
+    breakLines: state.breakpoints[state.activeId] ?? [],
+  });
+  return {
+    setBreakpoints: (lines) => {
+      dispatch({ type: 'breakpointsChanged', lines });
+    },
+    debugStart: (how) => {
+      dispatch({ type: 'debugUpdated', result: startDebug(inputs(), how) });
+    },
+    debugMove: (move) => {
+      if (state.debug !== null) {
+        dispatch({ type: 'debugUpdated', result: moveDebug(state.debug, move) });
+      }
+    },
+    debugBack: () => {
+      if (state.debug !== null) {
+        dispatch({ type: 'debugUpdated', result: stepBack(state.debug) });
+      }
+    },
+    debugStop: () => {
+      dispatch({ type: 'debugStopped' });
+    },
+    selectFrame: (index) => {
+      dispatch({ type: 'frameSelected', index });
+    },
+  };
+}
+
 export function runCommands(session: SimSession): RunCommands {
   const { state, dispatch } = session;
   const activeSource = (): string => activeScript(state)?.record.source ?? '';
   return {
+    ...debugCommands(session, activeSource),
     checkNow: () => {
       dispatch({ type: 'checkedNow' });
     },
```

**Step 9. Create `src/pybot-ide/sim/debugSession.test.ts`** with exactly this content (the whole file).

```ts
import { describe, expect, it } from 'vitest';
import { checkSource } from '@/pybot/check/check';
import { createIdlePyBot } from '@/pybot/runner';
import {
  breakableLines,
  moveDebug,
  selectFrame,
  startDebug,
  stepBack,
  type DebugInputs,
  type DebugResult,
  type DebugSession,
} from './debugSession';
import { createSeedGameState, DEFAULT_SEED, runTrial } from './session';

const SCRIPT = [
  'from pybot.v1 import memory',
  'from pybot.v1.debug import breakpoint',
  '',
  'def helper(v):',
  '    out = v + 1',
  '    memory["h"] = out',
  '    return out',
  '',
  'def main():',
  '    a = 10',
  '    b = helper(a)',
  '    breakpoint()',
  '    memory["b"] = b',
  '    return None',
  '',
].join('\n');

const inputsWith = (breakLines: readonly number[] = []): DebugInputs => ({
  source: SCRIPT,
  state: createSeedGameState(DEFAULT_SEED),
  pybot: createIdlePyBot(0),
  breakLines,
});

function sessionOf(result: DebugResult): DebugSession {
  if (result.kind !== 'paused') throw new Error(`expected a pause, got ${result.kind}`);
  return result.session;
}

const stop = (session: DebugSession): readonly [string, number] => [
  session.view.pause.reason,
  session.view.pause.line,
];

describe('debug session replay', () => {
  it('runs to the first breakpoint() call and shows the frame, its locals and uncommitted memory', () => {
    const session = sessionOf(startDebug(inputsWith(), 'run'));
    expect(stop(session)).toEqual(['breakpoint', 12]);
    expect(session.view.pause.frames.map((frame) => frame.name)).toEqual(['main']);
    expect(session.view.pause.frames[0]?.locals.map((local) => local.name)).toEqual(['a', 'b']);
    expect(session.view.memory).toEqual({ h: 11 });
    expect(session.view.changedKeys).toEqual(['h']);
    expect(session.frameIndex).toBe(0);
  });

  it('Continue past the last stop finishes the run with the same result as a Trial run', () => {
    const session = sessionOf(startDebug(inputsWith(), 'run'));
    const finished = moveDebug(session, 'continue');
    const trial = runTrial(SCRIPT, inputsWith().state, createIdlePyBot(0));
    expect(finished.kind).toBe('finished');
    if (finished.kind === 'finished' && trial.status !== 'check-error') {
      expect(finished.trial.memoryAfter).toEqual({ h: 11, b: 11 });
      expect(finished.trial).toEqual(trial);
    }
  });

  it('Into walks statement by statement, down into a call and back', () => {
    const first = sessionOf(startDebug(inputsWith(), 'into'));
    const second = sessionOf(moveDebug(first, 'into'));
    const third = sessionOf(moveDebug(second, 'into'));
    expect([stop(first), stop(second), stop(third)]).toEqual([
      ['step', 10],
      ['step', 11],
      ['step', 5],
    ]);
    expect(third.view.pause.frames.map((frame) => frame.name)).toEqual(['main', 'helper']);
    expect(third.frameIndex).toBe(1);
  });

  it('Over runs a call without stopping inside it, and Out leaves the current def', () => {
    const atCall = sessionOf(moveDebug(sessionOf(startDebug(inputsWith(), 'into')), 'into'));
    expect(stop(atCall)).toEqual(['step', 11]);
    expect(stop(sessionOf(moveDebug(atCall, 'over')))).toEqual(['step', 12]);
    const inside = sessionOf(moveDebug(atCall, 'into'));
    expect(stop(sessionOf(moveDebug(inside, 'out')))).toEqual(['step', 12]);
  });

  it('does not stop twice on a breakpoint() line that the user stepped onto', () => {
    const atCall = sessionOf(moveDebug(sessionOf(startDebug(inputsWith(), 'into')), 'into'));
    const onBreakpoint = sessionOf(moveDebug(atCall, 'over'));
    expect(stop(onBreakpoint)).toEqual(['step', 12]);
    expect(moveDebug(onBreakpoint, 'continue').kind).toBe('finished');
    expect(stop(sessionOf(moveDebug(onBreakpoint, 'into')))).toEqual(['step', 13]);
  });

  it('stops on marked lines inside defs and passes each one when continuing', () => {
    const first = sessionOf(startDebug(inputsWith([6, 13]), 'run'));
    const second = sessionOf(moveDebug(first, 'continue'));
    const third = sessionOf(moveDebug(second, 'continue'));
    expect([stop(first), stop(second), stop(third)]).toEqual([
      ['line', 6],
      ['breakpoint', 12],
      ['line', 13],
    ]);
    expect(moveDebug(third, 'continue').kind).toBe('finished');
  });

  it('Step Back replays the previous stop and stays put at the first one', () => {
    const first = sessionOf(startDebug(inputsWith(), 'into'));
    const second = sessionOf(moveDebug(first, 'into'));
    const back = sessionOf(stepBack(second));
    expect(stop(back)).toEqual(['step', 10]);
    expect(back.targets).toHaveLength(1);
    expect(stepBack(back)).toEqual({ kind: 'paused', session: back });
  });

  it('reports Check errors without running', () => {
    const result = startDebug({ ...inputsWith(), source: 'def main(:\n' }, 'run');
    expect(result.kind).toBe('check-error');
  });

  it('lists only lines of statements inside defs as breakable', () => {
    const checked = checkSource(SCRIPT);
    expect(checked.ok && breakableLines(checked.program)).toEqual([5, 6, 7, 10, 11, 12, 13, 14]);
  });

  it('selectFrame keeps the index inside the stack', () => {
    const inside = sessionOf(startDebug(inputsWith([6]), 'run'));
    expect(selectFrame(inside, 0).frameIndex).toBe(0);
    expect(selectFrame(inside, 9).frameIndex).toBe(1);
    expect(selectFrame(inside, -3).frameIndex).toBe(0);
  });
});
```

**Step 10. Create `src/pybot-ide/state/debugState.test.ts`** with exactly this content (the whole file).

```ts
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SEED as RECORD_SEED,
  LANGUAGE_VERSION,
  type ScriptRecord,
} from '../library/schema';
import { startDebug, type DebugResult, type DebugSession } from '../sim/debugSession';
import { createSeedGameState, DEFAULT_SEED } from '../sim/session';
import { createIdlePyBot } from '@/pybot/runner';
import { createIdeState, ideReducer, type IdeState } from './ideState';

const SOURCE = [
  'from pybot.v1 import memory',
  'from pybot.v1.debug import breakpoint',
  '',
  'def main():',
  '    memory["n"] = 1',
  '    breakpoint()',
  '    return None',
  '',
].join('\n');

const record = (id: string, source: string, order: number): ScriptRecord => ({
  id,
  name: id,
  source,
  order,
  languageVersion: LANGUAGE_VERSION,
  seed: RECORD_SEED,
  lastMemory: {},
});

const start = (): IdeState =>
  createIdeState({
    store: { create: () => Promise.resolve(), update: () => Promise.resolve() },
    scripts: [record('a', SOURCE, 1), record('b', 'x = 1\n', 2)],
    persistent: true,
    notices: [],
  });

function pausedResult(): DebugResult {
  return startDebug(
    {
      source: SOURCE,
      state: createSeedGameState(DEFAULT_SEED),
      pybot: createIdlePyBot(0),
      breakLines: [],
    },
    'run'
  );
}

function paused(): IdeState {
  return ideReducer(start(), { type: 'debugUpdated', result: pausedResult() });
}

function sessionOf(state: IdeState): DebugSession {
  if (state.debug === null) throw new Error('expected an open debug session');
  return state.debug;
}

describe('PyBot IDE debugger state', () => {
  it('keeps breakpoint lines per script and replaces them as the editor reports them', () => {
    const first = ideReducer(start(), { type: 'breakpointsChanged', lines: [5] });
    const second = ideReducer(first, { type: 'selected', id: 'b' });
    const third = ideReducer(second, { type: 'breakpointsChanged', lines: [1, 2] });
    expect(third.breakpoints).toEqual({ a: [5], b: [1, 2] });
  });

  it('opens a session on a pause and leaves the last run untouched', () => {
    const state = paused();
    expect(sessionOf(state).view.pause.line).toBe(6);
    expect(state.lastTrial).toBeNull();
  });

  it('turns a finished run into the same Trial result the Console shows, and closes the session', () => {
    const finished = ideReducer(paused(), {
      type: 'debugUpdated',
      result: { kind: 'finished', trial: runToEnd() },
    });
    expect(finished.debug).toBeNull();
    expect(finished.lastRunSummary?.mode).toBe('trial');
    expect(finished.lastRunSummary?.status).toBe('ok');
  });

  it('turns a Check error into a Check error summary and closes the session', () => {
    const state = ideReducer(paused(), {
      type: 'debugUpdated',
      result: { kind: 'check-error', diagnostics: [] },
    });
    expect(state.debug).toBeNull();
    expect(state.lastRunSummary?.status).toBe('check-error');
  });

  it('ignores edits and breakpoint changes while paused', () => {
    const state = paused();
    expect(ideReducer(state, { type: 'edited', source: 'y = 2\n' })).toBe(state);
    expect(ideReducer(state, { type: 'breakpointsChanged', lines: [4] })).toBe(state);
  });

  it('closes the session when the tab, the script list or the test game changes', () => {
    const base = paused();
    const forks = { type: 'sessionForked', seed: '1', gameState: base.gameState } as const;
    expect(ideReducer(base, { type: 'selected', id: 'b' }).debug).toBeNull();
    expect(ideReducer(base, forks).debug).toBeNull();
    expect(ideReducer(base, { type: 'debugStopped' }).debug).toBeNull();
  });

  it('selects a frame inside the stack and ignores the request when nothing is paused', () => {
    expect(sessionOf(ideReducer(paused(), { type: 'frameSelected', index: 5 })).frameIndex).toBe(0);
    const idle = start();
    expect(ideReducer(idle, { type: 'frameSelected', index: 0 }).debug).toBeNull();
  });
});

function runToEnd(): Extract<DebugResult, { readonly kind: 'finished' }>['trial'] {
  const result = startDebug(
    {
      source: SOURCE,
      state: createSeedGameState(DEFAULT_SEED),
      pybot: createIdlePyBot(0),
      breakLines: [],
    },
    'run'
  );
  if (result.kind !== 'paused') throw new Error('expected a pause');
  return {
    status: 'ok',
    commandText: 'None',
    plannedActions: [],
    memoryAfter: {},
    usage: result.session.view.usage,
    consoleLines: [],
    fault: null,
  };
}
```

## Checks for this PR

The files depend on each other, so run the fast loop (RULES.md section 4) **once, after step 10**, on every file this PR writes. Do not run `tsc` between steps 1 and 10.

`ideState.ts` has a 250-line file limit. The diff in step 6 moves the dialog reducers into `dialogState.ts` to stay under it. Do not skip that part of the diff.

```bash
npx vitest run src/pybot-ide/sim/debugSession.test.ts src/pybot-ide/state/debugState.test.ts
```

Expected: **17 tests passed** (10 in `debugSession.test.ts`, 7 in `debugState.test.ts`).

```bash
npx vitest run src/pybot-ide src/pybot/host
```

Expected: **370 tests passed**.

Nothing in this PR is visible in the IDE yet: the state and the commands exist, and no button calls them. That is intended; `knip:prod` passes because the state and the commands are wired into the reducer and `ideCommands`.

Commit message: `feat(pybot-ide): pure debug session, replay, and its IDE state`.

## Pull request description to use

Title: `feat(pybot-ide): pure debug session, replay, and its IDE state`

````markdown
Adds the debugger's brain without any UI: a pure session that replays `main()` to the next stop, the IDE state that holds a session and each script's breakpoint lines, and the commands that drive them. Editing and breakpoint changes are ignored while a session is open.

## Pull Request Explanation

```text
startDebug(inputs, how)  -> settle(inputs, [], target, null)
moveDebug(session, move) -> settle(inputs, targets, nextTarget(pause, move), pause)
stepBack(session)        -> settle(inputs, targets[:-2], targets[-2], null)
settle: replay; if the stop is a breakpoint() call on the line the user just stepped onto, replay once with skip+1
reducer: edits and breakpoint changes are ignored while paused; tab, fork, Trial and Step close the session
```

```mermaid
sequenceDiagram
  participant UI as command
  participant R as ideReducer
  participant D as debugSession
  participant V as VM (ide mode)
  UI->>D: startDebug / moveDebug / stepBack
  D->>V: runAndPlanFrom(options: target + breakLines)
  V-->>D: paused or finished
  D-->>UI: DebugResult
  UI->>R: debugUpdated(result)
  R-->>R: debug = session, or trial result and debug = null
```

### Risks and gaps

- `runAndPlan` is unchanged for its callers; `runAndPlanFrom` is new.
- Unused by any button until PR 4; covered by 17 unit tests.
- Replay is deterministic only because commands are planned after `main()` returns and queries are pure; a future host call with side effects would break that.
- `ideState.ts` was split to stay under the 250-line limit (`dialogState.ts`); behaviour is unchanged and its tests still pass.

Built on Haiku 5.5 (PB-159).

## Code Review Bundle

(paste the output of the pr-audit-handoff skill here, run once)
````
