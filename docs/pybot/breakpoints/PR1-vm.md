# PR 1: VM line breakpoints and a richer pause

Part of [BREAKPOINTS.md](../BREAKPOINTS.md). Read [RULES.md](RULES.md) first; it applies to every step below.

## Prompt to paste

```text
You are building PR 1 of docs/pybot/BREAKPOINTS.md on Haiku 5.5.
1. Read docs/pybot/breakpoints/RULES.md completely, then this whole runbook, before you change anything.
2. Carry out the steps below in order. Copy the code exactly (the copy rule in RULES.md section 1).
3. Run the checks where the steps say to, and compare the numbers with the ones written here.
4. Stop and report at the first STOP condition in RULES.md section 6.
5. Finish with RULES.md section 5. Open a Draft PR and arm auto-merge. Do not start another PR.
```

## Facts

|             |                                                                                                                                               |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Branch      | `pybot/ide-breakpoints-1-vm`                                                                                                                  |
| Starts from | `origin/main`                                                                                                                                 |
| Files       | `src/pybot/vm/debugTypes.ts`, `debugOps.ts`, `statements.ts` (edit); `src/pybot/vm/debugBreakpoints.test.ts` (new); `pybot-docs/VM.md` (edit) |

## Step 0. Prepare

This is the first PR. Start from a fresh `origin/main`.

```bash
git checkout -b pybot/ide-breakpoints-1-vm origin/main
```

If `node_modules` is missing, run `npm ci`.

## Steps 1 to 5. Write the code

**Step 1. Edit `src/pybot/vm/debugTypes.ts`.** Make exactly the changes in this diff. Lines starting with `-` go, lines starting with `+` are added, lines starting with a space are context that must already be in the file.

```diff
--- a/src/pybot/vm/debugTypes.ts
+++ b/src/pybot/vm/debugTypes.ts
@@ -40,11 +40,15 @@

 /** Snapshot returned when a run pauses at `breakpoint()` or a debugger step in `'ide'` mode. */
 export interface DebugPause {
-  readonly reason: 'breakpoint' | 'step';
+  readonly reason: 'breakpoint' | 'line' | 'step';
   readonly line: number;
   readonly col: number;
   readonly stepCount: number;
+  /** Breakpoint hits so far, this one included. Resuming with `skipBreakpoints` set to it passes this stop. */
+  readonly breakpointsHit: number;
   readonly frames: readonly DebugFrame[];
+  /** The script's module-level data names, sorted; defs, builtins and imported modules are left out. */
+  readonly globals: readonly DebugLocal[];
 }

 /** Normalised debugger stepping configuration carried inside VmState. */
@@ -53,6 +57,8 @@
   readonly stopAfterSteps?: number;
   readonly stepOverDepth?: number;
   readonly skipBreakpoints: number;
+  /** 1-based source lines that pause the run in `'ide'` mode, inside def bodies only. */
+  readonly breakLines: readonly number[];
 }

 /** Optional runtime configuration passed to `runProgram` / `runWithConsole`. */
@@ -63,11 +69,13 @@
   readonly stopAfterSteps?: number;
   readonly stepOverDepth?: number;
   readonly skipBreakpoints?: number;
+  readonly breakLines?: readonly number[];
 }

 export const DEFAULT_DEBUG_CONFIG: DebugConfig = Object.freeze({
   stepMode: 'run',
   skipBreakpoints: 0,
+  breakLines: Object.freeze([]),
 });

 export function resolveLimits(override?: Partial<VmRunLimits>): VmRunLimits {
@@ -93,5 +101,6 @@
     stopAfterSteps: options.stopAfterSteps,
     stepOverDepth: options.stepOverDepth,
     skipBreakpoints: options.skipBreakpoints ?? 0,
+    breakLines: options.breakLines ?? [],
   };
 }
```

**Step 2. Edit `src/pybot/vm/debugOps.ts`.** Make exactly the changes in this diff. Lines starting with `-` go, lines starting with `+` are added, lines starting with a space are context that must already be in the file.

```diff
--- a/src/pybot/vm/debugOps.ts
+++ b/src/pybot/vm/debugOps.ts
@@ -9,8 +9,17 @@
 import { NONE, typeName, type Value } from './values';
 import { arityFault } from './verbs';

+const MAX_REPR_CHARS = 200;
+const CODE_VALUE_TYPES: readonly Value['type'][] = Object.freeze([
+  'function',
+  'lambda',
+  'builtin',
+  'module',
+]);
+
 function safeRepr(value: Value): string {
-  return reprValue(value) ?? `<${typeName(value)}>`;
+  const text = reprValue(value) ?? `<${typeName(value)}>`;
+  return text.length > MAX_REPR_CHARS ? `${text.slice(0, MAX_REPR_CHARS)}...` : text;
 }

 function compareLocalNames(first: DebugLocal, second: DebugLocal): number {
@@ -27,6 +36,13 @@
     repr: safeRepr(value),
   }));
   return sortedBy(locals, compareLocalNames);
+}
+
+function captureGlobals(module: ReadonlyMap<string, Value>): readonly DebugLocal[] {
+  const data = [...module].filter(
+    ([, value]: readonly [string, Value]) => !CODE_VALUE_TYPES.includes(value.type)
+  );
+  return captureLocals(new Map(data));
 }

 function frameSnapshot(
@@ -46,11 +62,7 @@
 }

 /** Captures the active call stack and locals for a PyBotIDE debugger pause. */
-export function capturePause(
-  state: VmState,
-  reason: 'breakpoint' | 'step',
-  span: Span
-): DebugPause {
+export function capturePause(state: VmState, reason: DebugPause['reason'], span: Span): DebugPause {
   const lastIndex = state.frames.length - 1;
   const frames = state.frames.map((frame, index) =>
     frameSnapshot(frame, index === lastIndex, span, state.scope.values)
@@ -60,7 +72,9 @@
     line: span.line,
     col: span.col,
     stepCount: state.stepsExecuted,
+    breakpointsHit: state.breakpointsHit,
     frames,
+    globals: captureGlobals(state.module),
   };
 }

@@ -78,6 +92,24 @@
     return false;
   }
   return stepMode === 'step_into' || state.frames.length <= (stepOverDepth ?? state.frames.length);
+}
+
+/** What reaching a statement does: the state with any line-breakpoint hit counted, and the pause if it must stop. */
+export interface StatementGate {
+  readonly state: VmState;
+  readonly pause: DebugPause | undefined;
+}
+
+/** Decides, before a user statement runs, whether a marked line or a debugger step stops the run here. */
+export function gateStatement(state: VmState, span: Span): StatementGate {
+  const marked = isSteppableUserFrame(state) && state.debugConfig.breakLines.includes(span.line);
+  const counted = marked ? { ...state, breakpointsHit: state.breakpointsHit + 1 } : state;
+  if (marked && counted.breakpointsHit > counted.debugConfig.skipBreakpoints) {
+    return { state: counted, pause: capturePause(counted, 'line', span) };
+  }
+  return shouldPauseBeforeStep(counted)
+    ? { state: counted, pause: capturePause(counted, 'step', span) }
+    : { state: counted, pause: undefined };
 }

 function appendEvent(state: VmState, event: DebugEvent): VmState {
```

**Step 3. Edit `src/pybot/vm/statements.ts`.** Make exactly the changes in this diff. Lines starting with `-` go, lines starting with `+` are added, lines starting with a space are context that must already be in the file.

```diff
--- a/src/pybot/vm/statements.ts
+++ b/src/pybot/vm/statements.ts
@@ -12,7 +12,7 @@
 import { errorAt, type PyError } from './errors';
 import { evalExpr } from './expressions';
 import { execAugAssign } from './augment';
-import { capturePause, shouldPauseBeforeStep } from './debugOps';
+import { gateStatement } from './debugOps';
 import { execImport, execImportFrom } from './imports';
 import { execFor, execWhile } from './loops';
 import { spend } from './meter';
@@ -69,10 +69,13 @@
 }

 function execStatement(state: VmState, statement: Statement): Flow {
-  if (shouldPauseBeforeStep(state)) {
-    return { tag: 'paused', pause: capturePause(state, 'step', statement.span), state };
+  const gate = gateStatement(state, statement.span);
+  if (gate.pause !== undefined) {
+    return { tag: 'paused', pause: gate.pause, state: gate.state };
   }
-  const stepped = isUserFrame(state) ? { ...state, stepsExecuted: state.stepsExecuted + 1 } : state;
+  const stepped = isUserFrame(gate.state)
+    ? { ...gate.state, stepsExecuted: gate.state.stepsExecuted + 1 }
+    : gate.state;
   const charged = spend(stepped, statement.span);
   return charged.ok ? execCharged(charged.state, statement) : stepToFlow(charged);
 }
```

**Step 4. Create `src/pybot/vm/debugBreakpoints.test.ts`** with exactly this content (the whole file).

```ts
import { describe, expect, it } from 'vitest';
import { assertAccepted } from '../../../tests/pybot/support/checkAssert';
import type { DebugPause, VmOptions } from './debugTypes';
import { runProgramWithOptions } from './run';

const SOURCE = [
  'from pybot.v1.debug import breakpoint',
  'LIMIT = 5',
  'def helper(v):',
  '    out = v + 1',
  '    breakpoint()',
  '    return out',
  '',
  'def main():',
  '    a = 10',
  '    big = "x" * 300',
  '    b = helper(a)',
  '    return None',
  '',
].join('\n');

function run(options: VmOptions): ReturnType<typeof runProgramWithOptions> {
  return runProgramWithOptions(assertAccepted(SOURCE), {
    options: { debugMode: 'ide', ...options },
  });
}

function pauseOf(options: VmOptions): DebugPause {
  const { outcome } = run(options);
  if (outcome.status !== 'paused') throw new Error(`expected a pause, got ${outcome.status}`);
  return outcome.pause;
}

const stopOf = (options: VmOptions): readonly [DebugPause['reason'], number, number] => {
  const pause = pauseOf(options);
  return [pause.reason, pause.line, pause.breakpointsHit];
};

describe('line breakpoints in ide mode', () => {
  it('pauses before a marked line inside a def, counting the hit', () => {
    expect(stopOf({ breakLines: [11] })).toEqual(['line', 11, 1]);
    expect(pauseOf({ breakLines: [11] }).frames.map((frame) => frame.name)).toEqual(['main']);
  });

  it('passes the stops one by one as skipBreakpoints grows, then runs to the end', () => {
    const lines = [11, 5];
    expect(stopOf({ breakLines: lines, skipBreakpoints: 0 })).toEqual(['line', 11, 1]);
    expect(stopOf({ breakLines: lines, skipBreakpoints: 1 })).toEqual(['line', 5, 2]);
    expect(stopOf({ breakLines: lines, skipBreakpoints: 2 })).toEqual(['breakpoint', 5, 3]);
    expect(run({ breakLines: lines, skipBreakpoints: 3 }).outcome.status).toBe('returned');
  });

  it('ignores marked lines at module level and every marked line in noop mode', () => {
    expect(stopOf({ breakLines: [2, 3] })).toEqual(['breakpoint', 5, 1]);
    const noop = runProgramWithOptions(assertAccepted(SOURCE), {
      options: { debugMode: 'noop', breakLines: [11] },
    });
    expect(noop.outcome.status).toBe('returned');
  });

  it('counts a marked line that a step stops on, so the next resume does not stop there again', () => {
    const stepOptions: VmOptions = { breakLines: [11], stepMode: 'step_into', stopAfterSteps: 2 };
    expect(stopOf(stepOptions)).toEqual(['line', 11, 1]);
    expect(stopOf({ ...stepOptions, skipBreakpoints: 1 })).toEqual(['step', 11, 1]);
  });

  it('records the pause position the debugger needs to resume from it', () => {
    const pause = pauseOf({ breakLines: [11] });
    expect(pause.stepCount).toBe(2);
    expect(pause.breakpointsHit).toBe(1);
  });
});

describe('what a pause captures of the module', () => {
  it('lists module-level data, and leaves out defs and imported names', () => {
    const globals = pauseOf({ breakLines: [11] }).globals;
    expect(globals).toEqual([{ name: 'LIMIT', typeName: 'int', repr: '5' }]);
  });

  it('cuts a long local to 200 characters and a marker', () => {
    const main = pauseOf({ breakLines: [11] }).frames.at(0);
    const big = main?.locals.find((entry) => entry.name === 'big');
    expect(big?.repr).toHaveLength(203);
    expect(big?.repr.endsWith('...')).toBe(true);
  });
});
```

**Step 5. Edit `pybot-docs/VM.md`.** Make exactly the changes in this diff. Lines starting with `-` go, lines starting with `+` are added, lines starting with a space are context that must already be in the file.

```diff
--- a/pybot-docs/VM.md
+++ b/pybot-docs/VM.md
@@ -101,6 +101,7 @@

 - **In the live game (`debugMode: 'noop'`):** `breakpoint()`, `watch(expr)`, and `dump_memory()` execute as **safe no-ops** that never freeze or fault your ship or probes. Every call appends a structured event to the **`PythonVM`** log category under **Comms → Log** so you can inspect live behaviour safely.
 - **In PyBot IDE (`debugMode: 'ide'`):** `breakpoint()` pauses VM execution and captures the call stack, line/column, and per-frame local variables (`DebugPause`), supporting step-by-step inspection.
+- **Line breakpoints (`breakLines`, IDE only):** the IDE can also mark source lines. The VM pauses before running a marked statement inside a `def`, with reason `line`. A `DebugPause` carries its `reason` (`breakpoint`, `line` or `step`), the `line` and `col`, the `stepCount`, the `breakpointsHit` so far, the call `frames` with their locals, and the script's module-level `globals`. Resuming means running again with `skipBreakpoints` set to `breakpointsHit`; a marked line in `'noop'` mode is ignored.

 ## 5. Runtime Error & Fault Reference

```

## Checks for this PR

After step 3 (the three VM files), run the fast loop from RULES.md section 4 on them. After step 4 (the test file):

```bash
npx vitest run src/pybot/vm/debugBreakpoints.test.ts src/pybot/vm/debugAndTelemetry.test.ts
```

Expected: every test passes, and `debugBreakpoints.test.ts` reports **7 passed**.

```bash
npx vitest run src/pybot
```

Expected: **3,189 tests passed** (about 2 minutes). A test that compares a whole `DebugPause` would fail here; none does today. If one does, STOP and report it.

## PR-specific checks (RULES.md section 5, step 4)

```bash
npm run pybot:docs:check
npm run build
npm run check:bundle
```

`pybot:docs:check` must end with `strict MkDocs build succeeded`. If Python or MkDocs cannot start on this machine, say so in the PR and leave it to CI. `check:bundle` must pass; report its numbers in the PR, because `src/pybot/vm` also ships in the game.

Commit message: `feat(pybot): line breakpoints and a richer DebugPause in the VM`.

## Pull request description to use

Title: `feat(pybot): line breakpoints and a richer DebugPause in the VM`

````markdown
Adds line breakpoints to the Python VM's IDE mode. A pause now also reports how many breakpoints were hit and the script's module-level data. Nothing changes in the live game: marked lines are ignored outside IDE mode, and `breakpoint()` stays a no-op there.

## Pull Request Explanation

```text
before each user statement, in 'ide' mode:
    marked = line is in breakLines
    if marked: breakpointsHit += 1
    if marked and breakpointsHit > skipBreakpoints: pause(reason 'line')
    elif the step target says stop: pause(reason 'step')
    else run the statement
pause now also carries breakpointsHit and globals (data only, values cut at 200 characters)
```

```mermaid
flowchart TD
  S[statement in a def] --> M{line marked and mode ide}
  M -->|no| T{step target reached}
  M -->|yes| H[breakpointsHit + 1] --> K{hits > skipBreakpoints}
  K -->|yes| P[pause: line]
  K -->|no| T
  T -->|yes| Q[pause: step]
  T -->|no| R[run the statement]
```

### Risks and gaps

- `DebugPause` gained two fields and a third `reason`; any consumer that compares a whole pause object must be updated (none exists today).
- A marked line at module level, or on `else:`, never pauses; only statements inside a def do.
- One extra array lookup per statement in IDE mode only; bundle check numbers are in the PR.

Built on Haiku 5.5 (PB-159).

## Code Review Bundle

(paste the output of the pr-audit-handoff skill here, run once)
````
