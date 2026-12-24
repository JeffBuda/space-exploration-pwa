# PR 4: Debug controls, the Debugger pane, and the paused workbench

Part of [BREAKPOINTS.md](../BREAKPOINTS.md). Read [RULES.md](RULES.md) first; it applies to every step below.

## Prompt to paste

```text
You are building PR 4 of docs/pybot/BREAKPOINTS.md on Haiku 5.5.
1. Read docs/pybot/breakpoints/RULES.md completely, then this whole runbook, before you change anything.
2. Carry out the steps below in order. Copy the code exactly (the copy rule in RULES.md section 1).
3. Run the checks where the steps say to, and compare the numbers with the ones written here.
4. Stop and report at the first STOP condition in RULES.md section 6.
5. Finish with RULES.md section 5. Open a Draft PR and arm auto-merge. Do not start another PR.
```

## Facts

|             |                                                                                                                                                                                |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Branch      | `pybot/ide-breakpoints-4-ui`                                                                                                                                                   |
| Starts from | `origin/main`                                                                                                                                                                  |
| Files       | `src/pybot-ide/ui/*` (3 new, 5 edited), `sim/debugSession.ts`, `help/paneHelp.ts`, `Debugger.test.tsx` (new), `tests/pybot/ide/simulation.spec.ts`, `pybot-docs/IDE.md` (edit) |

## Step 0. Prepare

Before anything else, confirm PR 3 is merged into `main`:

```bash
git fetch origin
git grep -n "export function debugExtensions" origin/main -- src/pybot-ide/editor/debugExtensions.ts
```

That command must print at least one line. If it prints nothing, STOP: PR 3 has not merged yet.

```bash
git checkout -b pybot/ide-breakpoints-4-ui origin/main
```

If `node_modules` is missing, run `npm ci`.

## Steps 1 to 13. Write the code

**Step 1. Edit `src/pybot-ide/sim/debugSession.ts`.** Make exactly the changes in this diff. Lines starting with `-` go, lines starting with `+` are added, lines starting with a space are context that must already be in the file.

```diff
--- a/src/pybot-ide/sim/debugSession.ts
+++ b/src/pybot-ide/sim/debugSession.ts
@@ -214,3 +214,14 @@
   const last = session.view.pause.frames.length - 1;
   return { ...session, frameIndex: Math.min(Math.max(index, 0), Math.max(last, 0)) };
 }
+
+/** The source line the editor tints: the line of the frame the Call stack has selected. */
+export function pausedLineOf(session: DebugSession): number {
+  return session.view.pause.frames.at(session.frameIndex)?.line ?? session.view.pause.line;
+}
+
+/** Changes whenever a stop or a selected frame does, so the editor remounts with the new tint. */
+export function debugKeyOf(session: DebugSession | null): string {
+  if (session === null) return 'edit';
+  return `${session.view.pause.stepCount}-${session.targets.length}-${session.frameIndex}`;
+}
```

**Step 2. Create `src/pybot-ide/ui/debugSections.tsx`** with exactly this content (the whole file).

```tsx
import type { ReactNode } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { DEFAULT_VM_LIMITS } from '@/pybot/limits';
import type { DebugEvent, DebugFrame, DebugLocal } from '@/pybot/vm/debugTypes';
import type { Usage } from '@/pybot/vm/run';
import { COMPACT_BUTTON } from './density';
import type { IdeElement } from './element';

const EMPTY_TEXT = 'text-xs text-muted-foreground';

export function Section({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactNode;
}): IdeElement {
  return (
    <section aria-label={title} className="flex flex-col gap-1 px-2 py-1.5">
      <h3 className="text-xs font-semibold text-secondary-foreground">{title}</h3>
      {children}
    </section>
  );
}

export function VariableTable({
  title,
  rows,
  empty,
}: {
  readonly title: string;
  readonly rows: readonly DebugLocal[];
  readonly empty: string;
}): IdeElement {
  return (
    <Section title={title}>
      {rows.length === 0 ? (
        <p className={EMPTY_TEXT}>{empty}</p>
      ) : (
        <table className="w-full text-left font-mono text-xs">
          <thead className="sr-only">
            <tr>
              <th>Name</th>
              <th>Type</th>
              <th>Value</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.name}>
                <td className="pr-2 align-top">{row.name}</td>
                <td className="pr-2 align-top text-muted-foreground">{row.typeName}</td>
                <td className="break-all">{row.repr}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Section>
  );
}

interface FrameRow {
  readonly frame: DebugFrame;
  readonly index: number;
}

export function CallStackList({
  frames,
  selected,
  onSelect,
}: {
  readonly frames: readonly DebugFrame[];
  readonly selected: number;
  readonly onSelect: (index: number) => void;
}): IdeElement {
  const rows = frames.map((frame, index): FrameRow => ({ frame, index }));
  const innermostFirst = rows.reduceRight<readonly FrameRow[]>((acc, row) => [...acc, row], []);
  return (
    <Section title="Call stack">
      <ul className="flex flex-col gap-0.5">
        {innermostFirst.map(({ frame, index }) => (
          <li key={index}>
            <ActionButton
              variant={index === selected ? 'secondary' : 'ghost'}
              size="sm"
              className={`${COMPACT_BUTTON} w-full justify-start font-mono text-xs`}
              aria-current={index === selected}
              onClick={() => {
                onSelect(index);
              }}
            >
              {`${frame.name} · line ${frame.line}`}
            </ActionButton>
          </li>
        ))}
      </ul>
    </Section>
  );
}

interface MeterRow {
  readonly label: string;
  readonly used: number;
  readonly limit: number;
}

function meterRows(usage: Usage): readonly MeterRow[] {
  return [
    { label: 'Instructions', used: usage.instructions, limit: DEFAULT_VM_LIMITS.instructions },
    { label: 'Call depth', used: usage.peakStack, limit: DEFAULT_VM_LIMITS.callDepth },
    { label: 'Allocations', used: usage.allocations, limit: DEFAULT_VM_LIMITS.allocations },
    { label: 'Memory bytes', used: usage.memoryBytes, limit: DEFAULT_VM_LIMITS.memoryBytes },
  ];
}

export function UsageMeters({ usage }: { readonly usage: Usage }): IdeElement {
  return (
    <Section title="Limits used so far">
      {meterRows(usage).map((row) => (
        <ProgressMeter
          key={row.label}
          label={`${row.label}: ${row.used} of ${row.limit}`}
          ariaLabel={row.label}
          value={(row.used / row.limit) * 100}
          tone={row.used / row.limit >= 0.8 ? 'caution' : 'action'}
        />
      ))}
    </Section>
  );
}

export function BreakpointList({
  lines,
  breakable,
}: {
  readonly lines: readonly number[];
  readonly breakable: readonly number[];
}): IdeElement {
  return (
    <Section title="Breakpoints">
      {lines.length === 0 ? (
        <p className={EMPTY_TEXT}>No breakpoints. Click a line number or press F9 in the editor.</p>
      ) : (
        <ul className="font-mono text-xs">
          {lines.map((line) => (
            <li key={line}>
              {breakable.includes(line)
                ? `Line ${line}`
                : `Line ${line} will not pause: it is not a statement inside a def`}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function describeEvent(event: DebugEvent): string {
  if (event.kind === 'watch') return `watch at line ${event.line}: ${event.valueRepr ?? ''}`;
  if (event.kind === 'dump_memory') {
    return `dump_memory at line ${event.line}: ${event.memoryBytes ?? 0} bytes`;
  }
  return `breakpoint() at line ${event.line}`;
}

export function DebugEventList({ events }: { readonly events: readonly DebugEvent[] }): IdeElement {
  const rows = events.map((event, index) => {
    const text = describeEvent(event);
    const repeat = events.slice(0, index).filter((other) => describeEvent(other) === text).length;
    return { text, repeat };
  });
  return (
    <Section title="Debug calls so far">
      {rows.length === 0 ? (
        <p className={EMPTY_TEXT}>
          The script has not called watch, dump_memory or breakpoint yet.
        </p>
      ) : (
        <ul className="font-mono text-xs">
          {rows.map((row) => (
            <li key={`${row.text}:${row.repeat}`}>{row.text}</li>
          ))}
        </ul>
      )}
    </Section>
  );
}
```

**Step 3. Create `src/pybot-ide/ui/DebugStrip.tsx`** with exactly this content (the whole file).

```tsx
import type { ReactNode } from 'react';
import { ActionButton, type ActionButtonProps } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import type { DebugPause } from '@/pybot/vm/debugTypes';
import type { DebugMove, DebugSession } from '../sim/debugSession';
import type { IdeCommands } from '../state/ideCommands';
import { COMPACT_BUTTON } from './density';
import type { IdeElement } from './element';

type DebugCommands = Pick<IdeCommands, 'debugStart' | 'debugMove' | 'debugBack' | 'debugStop'>;

interface DebugStripProps {
  readonly session: DebugSession | null;
  readonly commands: DebugCommands;
}

const REASON_TEXT: Readonly<Record<DebugPause['reason'], string>> = Object.freeze({
  breakpoint: 'breakpoint() call',
  line: 'breakpoint',
  step: 'step',
});

function DebugButton({
  children,
  ...props
}: Pick<ActionButtonProps, 'variant' | 'disabled' | 'title' | 'onClick'> & {
  readonly children: ReactNode;
}): IdeElement {
  return (
    <ActionButton size="sm" className={COMPACT_BUTTON} {...props}>
      {children}
    </ActionButton>
  );
}

function IdleControls({ commands }: { readonly commands: DebugCommands }): IdeElement {
  return (
    <>
      <DebugButton
        variant="default"
        title="Run to the first breakpoint"
        onClick={() => {
          commands.debugStart('run');
        }}
      >
        Debug
      </DebugButton>
      <DebugButton
        variant="outline"
        title="Pause on the first line of main()"
        onClick={() => {
          commands.debugStart('into');
        }}
      >
        Step Into
      </DebugButton>
      <span className="text-[11px] text-muted-foreground">
        Click a line number or press F9 to set a breakpoint.
      </span>
    </>
  );
}

const MOVES: readonly { readonly label: string; readonly move: DebugMove }[] = Object.freeze([
  { label: 'Continue', move: 'continue' },
  { label: 'Step Into', move: 'into' },
  { label: 'Step Over', move: 'over' },
  { label: 'Step Out', move: 'out' },
]);

function PausedControls({
  session,
  commands,
}: {
  readonly session: DebugSession;
  readonly commands: DebugCommands;
}): IdeElement {
  const { pause } = session.view;
  return (
    <>
      {MOVES.map(({ label, move }) => (
        <DebugButton
          key={move}
          variant={move === 'continue' ? 'default' : 'outline'}
          onClick={() => {
            commands.debugMove(move);
          }}
        >
          {label}
        </DebugButton>
      ))}
      <DebugButton
        variant="outline"
        disabled={session.targets.length < 2}
        onClick={commands.debugBack}
      >
        Step Back
      </DebugButton>
      <DebugButton variant="destructive" onClick={commands.debugStop}>
        Stop
      </DebugButton>
      <StatusBadge tone="caution" compact>
        {`Paused at line ${pause.line} (${REASON_TEXT[pause.reason]})`}
      </StatusBadge>
    </>
  );
}

/** The debugger's buttons: Debug and Step Into while idle; the six moves and the stop reason while paused. */
export function DebugStrip({ session, commands }: DebugStripProps): IdeElement {
  return (
    <div
      role="group"
      aria-label="Debug controls"
      className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-border bg-muted/20 px-2 py-1"
    >
      {session === null ? (
        <IdleControls commands={commands} />
      ) : (
        <PausedControls session={session} commands={commands} />
      )}
    </div>
  );
}
```

**Step 4. Create `src/pybot-ide/ui/DebuggerPane.tsx`** with exactly this content (the whole file).

```tsx
import { StatusBadge } from '@/components/elements/StatusBadge';
import type { DebugSession } from '../sim/debugSession';
import type { IdeCommands } from '../state/ideCommands';
import {
  BreakpointList,
  CallStackList,
  DebugEventList,
  UsageMeters,
  VariableTable,
} from './debugSections';
import type { IdeElement } from './element';
import { IdePane } from './IdePane';

interface DebuggerPaneProps {
  readonly session: DebugSession;
  readonly breakpoints: readonly number[];
  readonly selectFrame: IdeCommands['selectFrame'];
}

/** What the VM holds at the stop: the stack, the selected call's variables, the globals, limits and breakpoints. */
export function DebuggerPane({ session, breakpoints, selectFrame }: DebuggerPaneProps): IdeElement {
  const { pause, usage, events } = session.view;
  const frame = pause.frames.at(session.frameIndex);
  return (
    <IdePane
      id="debugger"
      badge={
        <StatusBadge tone="caution" compact>
          {`Paused at line ${pause.line}`}
        </StatusBadge>
      }
    >
      <CallStackList frames={pause.frames} selected={session.frameIndex} onSelect={selectFrame} />
      <VariableTable
        title={frame === undefined ? 'Locals' : `Locals of ${frame.name}`}
        rows={frame?.locals ?? []}
        empty="This call has no variables yet."
      />
      <VariableTable
        title="Globals"
        rows={pause.globals}
        empty="The script has no module-level data."
      />
      <UsageMeters usage={usage} />
      <BreakpointList lines={breakpoints} breakable={session.breakableLines} />
      <DebugEventList events={events} />
    </IdePane>
  );
}
```

**Step 5. Replace `src/pybot-ide/ui/RunControlsBar.tsx`** with exactly this content (the whole file; the old content goes).

```tsx
import { ActionButton, type ActionButtonProps } from '@/components/elements/ActionButton';
import { COMPACT_BUTTON } from './density';
import type { IdeElement } from './element';

interface RunControlsBarProps {
  readonly canSave: boolean;
  readonly onSave: () => void;
  readonly onCheck: () => void;
  readonly onTrialRun: () => void;
  readonly onStep: () => void;
  /** The script is paused in the debugger: running another trial or step would change what is paused. */
  readonly paused: boolean;
}

function RunButton(props: ActionButtonProps): IdeElement {
  return <ActionButton size="sm" className={COMPACT_BUTTON} {...props} />;
}

/** The editor pane's actions: keep the script, validate it, preview a run, or run one step for real. */
export function RunControlsBar({
  canSave,
  onSave,
  onCheck,
  onTrialRun,
  onStep,
  paused,
}: RunControlsBarProps): IdeElement {
  return (
    <div role="group" aria-label="Run controls" className="flex flex-wrap items-center gap-1.5">
      <RunButton variant="outline" disabled={!canSave} title="Save (Ctrl/Cmd+S)" onClick={onSave}>
        Save
      </RunButton>
      <RunButton variant="outline" onClick={onCheck}>
        Check
      </RunButton>
      <RunButton variant="default" disabled={paused} onClick={onTrialRun}>
        Trial run
      </RunButton>
      <RunButton variant="secondary" disabled={paused} onClick={onStep}>
        Step
      </RunButton>
    </div>
  );
}
```

**Step 6. Replace `src/pybot-ide/ui/MemoryPanel.tsx`** with exactly this content (the whole file; the old content goes).

```tsx
import type { JsonObject } from '@/pybot/runner';
import type { IdeElement } from './element';

interface MemoryPanelProps {
  readonly memory: JsonObject;
  /** Keys whose value differs from the memory the run began with; only set while the script is paused. */
  readonly changedKeys?: readonly string[];
}

export function MemoryPanel({ memory, changedKeys }: MemoryPanelProps): IdeElement {
  return (
    <>
      {changedKeys === undefined ? null : (
        <p className="px-2 pt-1 text-xs text-muted-foreground">
          {changedKeys.length === 0
            ? 'No key has changed since the run began.'
            : `Changed since the run began: ${changedKeys.join(', ')}`}
        </p>
      )}
      <pre aria-label="Memory JSON" className="p-2 font-mono text-xs">
        {JSON.stringify(memory, null, 2)}
      </pre>
    </>
  );
}
```

**Step 7. Edit `src/pybot-ide/ui/EditorColumn.tsx`.** Make exactly the changes in this diff. Lines starting with `-` go, lines starting with `+` are added, lines starting with a space are context that must already be in the file.

```diff
--- a/src/pybot-ide/ui/EditorColumn.tsx
+++ b/src/pybot-ide/ui/EditorColumn.tsx
@@ -1,7 +1,11 @@
 import { ActionButton } from '@/components/elements/ActionButton';
 import { CodeEditor } from '../editor/CodeEditor';
-import { activeScript, isDirty, type LibraryScript } from '../state/ideState';
+import type { DebugEditorOptions } from '../editor/debugExtensions';
+import { debugKeyOf, pausedLineOf } from '../sim/debugSession';
+import type { IdeCommands } from '../state/ideCommands';
+import { activeScript, isDirty, type IdeState, type LibraryScript } from '../state/ideState';
 import { COMPACT_BUTTON } from './density';
+import { DebugStrip } from './DebugStrip';
 import type { IdeElement } from './element';
 import { IdePane } from './IdePane';
 import type { PanelProps } from './panelProps';
@@ -19,6 +23,15 @@
   );
 }

+function debugOptionsOf(state: IdeState, commands: IdeCommands): DebugEditorOptions {
+  return {
+    breakpoints: state.breakpoints[state.activeId] ?? [],
+    onBreakpointsChange: commands.setBreakpoints,
+    pausedLine: state.debug === null ? null : pausedLineOf(state.debug),
+    locked: state.debug !== null,
+  };
+}
+
 function EditorBody({
   state,
   commands,
@@ -27,11 +40,12 @@
   if (active === undefined) return <EmptyEditor onNew={commands.newScript} />;
   return (
     <CodeEditor
-      key={`${state.revision}-${String(state.showWhitespace)}`}
+      key={`${state.revision}-${String(state.showWhitespace)}-${debugKeyOf(state.debug)}`}
       initialSource={active.record.source}
       onEdit={commands.edit}
       onSave={commands.save}
       showWhitespace={state.showWhitespace}
+      debug={debugOptionsOf(state, commands)}
     />
   );
 }
@@ -69,10 +83,16 @@
             onCheck={commands.checkNow}
             onTrialRun={commands.trialRun}
             onStep={commands.stepRun}
+            paused={state.debug !== null}
           />
         }
       >
-        <EditorBody state={state} commands={commands} active={active} />
+        <div className="flex h-full min-h-0 flex-col">
+          <DebugStrip session={state.debug} commands={commands} />
+          <div className="min-h-0 flex-1">
+            <EditorBody state={state} commands={commands} active={active} />
+          </div>
+        </div>
       </IdePane>
     </div>
   );
```

**Step 8. Edit `src/pybot-ide/ui/workbenchParts.tsx`.** Make exactly the changes in this diff. Lines starting with `-` go, lines starting with `+` are added, lines starting with a space are context that must already be in the file.

```diff
--- a/src/pybot-ide/ui/workbenchParts.tsx
+++ b/src/pybot-ide/ui/workbenchParts.tsx
@@ -10,22 +10,41 @@
 import { ProblemsPanel } from './ProblemsPanel';
 import { EngineTruthPanel, ScriptViewPanel } from './StateViewerPanel';

-export function ScriptViewPane({ state }: PanelProps): IdeElement {
+function FrozenBadge({ state }: PanelProps): IdeElement | null {
+  return state.debug === null ? null : (
+    <StatusBadge tone="caution" compact>
+      Frozen while paused
+    </StatusBadge>
+  );
+}
+
+export function ScriptViewPane({ state, commands }: PanelProps): IdeElement {
   return (
-    <IdePane id="scriptView" badge={<StatusBadge compact>Read-only</StatusBadge>}>
+    <IdePane
+      id="scriptView"
+      badge={
+        <>
+          <StatusBadge compact>Read-only</StatusBadge>
+          <FrozenBadge state={state} commands={commands} />
+        </>
+      }
+    >
       <ScriptViewPanel scriptView={scriptViewSnapshot(state.gameState, state.pybot)} />
     </IdePane>
   );
 }

-export function EngineTruthPane({ state }: PanelProps): IdeElement {
+export function EngineTruthPane({ state, commands }: PanelProps): IdeElement {
   return (
     <IdePane
       id="engineTruth"
       badge={
-        <StatusBadge tone="caution" compact>
-          scripts cannot see this
-        </StatusBadge>
+        <>
+          <StatusBadge tone="caution" compact>
+            scripts cannot see this
+          </StatusBadge>
+          <FrozenBadge state={state} commands={commands} />
+        </>
       }
     >
       <EngineTruthPanel gameState={state.gameState} />
@@ -46,7 +65,7 @@
     <IdePane id="console">
       <ConsolePanel
         summary={state.lastRunSummary}
-        consoleLines={state.consoleLines}
+        consoleLines={state.debug?.view.consoleLines ?? state.consoleLines}
         counters={state.pybot.counters}
         pybotMode={state.pybot.mode}
         lastCommands={state.lastCommands}
@@ -60,18 +79,22 @@
   const trial = state.lastTrial;
   const preview = trial !== null && trial.status !== 'check-error' ? trial.memoryAfter : null;
   return (
-    <IdePane
-      id="memory"
-      badge={
-        preview === null ? null : (
-          <StatusBadge tone="caution" compact>
-            Trial preview
-          </StatusBadge>
-        )
-      }
-    >
-      <MemoryPanel memory={preview ?? state.pybot.memory} />
+    <IdePane id="memory" badge={memoryBadge(state.debug !== null, preview !== null)}>
+      {state.debug === null ? (
+        <MemoryPanel memory={preview ?? state.pybot.memory} />
+      ) : (
+        <MemoryPanel memory={state.debug.view.memory} changedKeys={state.debug.view.changedKeys} />
+      )}
     </IdePane>
+  );
+}
+
+function memoryBadge(paused: boolean, trialPreview: boolean): IdeElement | null {
+  if (!paused && !trialPreview) return null;
+  return (
+    <StatusBadge tone="caution" compact>
+      {paused ? 'Paused, not saved' : 'Trial preview'}
+    </StatusBadge>
   );
 }

```

**Step 9. Edit `src/pybot-ide/ui/workbenchPanes.tsx`.** Make exactly the changes in this diff. Lines starting with `-` go, lines starting with `+` are added, lines starting with a space are context that must already be in the file.

```diff
--- a/src/pybot-ide/ui/workbenchPanes.tsx
+++ b/src/pybot-ide/ui/workbenchPanes.tsx
@@ -1,4 +1,5 @@
 import type { IdeProblem } from '../check/problems';
+import { DebuggerPane } from './DebuggerPane';
 import { EditorColumn } from './EditorColumn';
 import { IdePane } from './IdePane';
 import type { PanelProps } from './panelProps';
@@ -27,7 +28,25 @@
   props: PanelProps,
   problems: readonly IdeProblem[]
 ): readonly SplitPane[] {
+  const { debug, breakpoints, activeId } = props.state;
+  const debugger_: readonly SplitPane[] =
+    debug === null
+      ? []
+      : [
+          {
+            id: 'debugger',
+            weight: 3.5,
+            node: (
+              <DebuggerPane
+                session={debug}
+                breakpoints={breakpoints[activeId] ?? []}
+                selectFrame={props.commands.selectFrame}
+              />
+            ),
+          },
+        ];
   const panes: readonly SplitPane[] = [
+    ...debugger_,
     { id: 'check', weight: 2, node: <CheckPane problems={problems} /> },
     { id: 'console', weight: 2.4, node: <ConsolePane {...props} /> },
     { id: 'memory', weight: 1.6, node: <MemoryPane {...props} /> },
```

**Step 10. Edit `src/pybot-ide/help/paneHelp.ts`.** Make exactly the changes in this diff. Lines starting with `-` go, lines starting with `+` are added, lines starting with a space are context that must already be in the file.

```diff
--- a/src/pybot-ide/help/paneHelp.ts
+++ b/src/pybot-ide/help/paneHelp.ts
@@ -1,5 +1,13 @@
 export type PaneId =
-  'editor' | 'scriptView' | 'engineTruth' | 'check' | 'console' | 'memory' | 'log' | 'reference';
+  | 'editor'
+  | 'scriptView'
+  | 'engineTruth'
+  | 'check'
+  | 'console'
+  | 'memory'
+  | 'log'
+  | 'reference'
+  | 'debugger';

 export interface PaneHelp {
   readonly title: string;
@@ -51,6 +59,12 @@
     how: 'Pick a type in the filter to narrow it down, and use Copy to take the visible lines with you. New lines appear after each Step.',
     why: 'It shows the effect of each step on the game in plain words, so you can confirm that your script did what you intended.',
   },
+  debugger: {
+    title: 'Debugger',
+    what: 'What the script holds at the line where it is paused: the call stack, the variables of each call, the module-level data, how much of each limit the run has used, and your breakpoints.',
+    how: 'Pick a call in the stack to see its variables and its line in the editor. Use Continue, Step Into, Step Over, Step Out and Step Back above the editor to move, and Stop to leave. The game does not change while the script is paused.',
+    why: 'You see exactly why the script made a choice before it makes it, and how close it is to its limits.',
+  },
   reference: {
     title: 'Reference',
     what: 'A searchable guide to the commands and helpers your script can use.',
```

**Step 11. Create `src/pybot-ide/Debugger.test.tsx`** with exactly this content (the whole file).

```tsx
import { EditorView } from '@codemirror/view';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PyBotIde } from './App';
import { DEFAULT_SEED, LANGUAGE_VERSION, type ScriptRecord } from './library/schema';
import type { OpenedLibrary, ScriptShell } from './library/scriptStore';

const SOURCE = [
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

const script: ScriptRecord = {
  id: 'a',
  name: 'Debug me',
  source: SOURCE,
  order: 1,
  languageVersion: LANGUAGE_VERSION,
  seed: DEFAULT_SEED,
  lastMemory: {},
};

const library: OpenedLibrary = {
  store: { create: () => Promise.resolve(), update: () => Promise.resolve() },
  scripts: [script],
  persistent: true,
  notices: [],
};

const shell: ScriptShell = {
  readText: () => Promise.resolve(''),
  download: vi.fn(),
  newId: () => 'new-id',
  copyText: () => Promise.resolve(),
  loadGameSave: () => Promise.resolve(null),
};

async function renderIde(): Promise<HTMLElement> {
  const opening = Promise.resolve(library);
  const result = await act(() =>
    Promise.resolve(render(<PyBotIde opening={opening} shell={shell} />))
  );
  return result.container;
}

function editorView(container: HTMLElement): EditorView | null {
  const content = container.querySelector<HTMLElement>('.cm-content');
  return content === null ? null : EditorView.findFromDOM(content);
}

const press = (name: string): void => {
  fireEvent.click(screen.getByRole('button', { name }));
};
const pane = (name: string): HTMLElement => screen.getByRole('region', { name });
const controls = (): HTMLElement => screen.getByRole('group', { name: 'Debug controls' });

describe('PyBotIDE debugger', () => {
  it('Debug pauses at breakpoint(), shows the stack, locals and uncommitted memory, and locks the editor', async () => {
    const container = await renderIde();
    press('Debug');
    expect(
      within(controls()).getByText('Paused at line 12 (breakpoint() call)')
    ).toBeInTheDocument();
    expect(
      within(pane('Call stack')).getByRole('button', { name: 'main · line 12' })
    ).toBeInTheDocument();
    const locals = within(pane('Locals of main')).getAllByRole('row');
    expect(locals.slice(1).map((row) => row.textContent)).toEqual(['aint10', 'bint11']);
    expect(screen.getByText('Changed since the run began: h')).toBeInTheDocument();
    expect(screen.getByText('Paused, not saved')).toBeInTheDocument();
    expect(editorView(container)?.state.readOnly).toBe(true);
    expect(container.querySelector('.cm-paused-line')?.textContent).toBe('    breakpoint()');
    expect(screen.getByRole('button', { name: 'Trial run' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Step' })).toBeDisabled();
  });

  it('Step Into and Step Back move between stops, and Stop returns to an editable script', async () => {
    const container = await renderIde();
    press('Step Into');
    expect(within(controls()).getByText('Paused at line 10 (step)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Step Back' })).toBeDisabled();
    press('Step Into');
    press('Step Into');
    expect(within(controls()).getByText('Paused at line 5 (step)')).toBeInTheDocument();
    expect(
      within(pane('Call stack'))
        .getAllByRole('button')
        .map((b) => b.textContent)
    ).toEqual(['helper · line 5', 'main · line 11']);
    press('Step Back');
    expect(within(controls()).getByText('Paused at line 11 (step)')).toBeInTheDocument();
    press('Stop');
    expect(screen.queryByRole('region', { name: 'Call stack' })).not.toBeInTheDocument();
    expect(editorView(container)?.state.readOnly).toBe(false);
    expect(screen.getByRole('button', { name: 'Trial run' })).toBeEnabled();
  });

  it('picking an outer frame swaps the locals and moves the tint to that frame line', async () => {
    const container = await renderIde();
    press('Step Into');
    press('Step Into');
    press('Step Into');
    fireEvent.click(within(pane('Call stack')).getByRole('button', { name: 'main · line 11' }));
    expect(
      within(pane('Locals of main'))
        .getAllByRole('row')
        .slice(1)
        .map((row) => row.textContent)
    ).toEqual(['aint10']);
    expect(container.querySelector('.cm-paused-line')?.textContent).toBe('    b = helper(a)');
  });

  it('Continue past the last stop shows the run result in the Console and closes the session', async () => {
    await renderIde();
    press('Debug');
    press('Continue');
    expect(screen.queryByRole('group', { name: 'Debug controls' })?.textContent).not.toContain(
      'Paused'
    );
    expect(screen.getByText('Trial run: ok')).toBeInTheDocument();
  });

  it('F9 sets a breakpoint that Debug then stops on, listed with its line', async () => {
    const container = await renderIde();
    const view = editorView(container);
    act(() => {
      view?.dispatch({ selection: { anchor: view.state.doc.line(5).from } });
    });
    fireEvent.keyDown(view?.contentDOM ?? container, { key: 'F9' });
    press('Debug');
    expect(within(controls()).getByText('Paused at line 5 (breakpoint)')).toBeInTheDocument();
    expect(within(pane('Breakpoints')).getByText('Line 5')).toBeInTheDocument();
  });
});
```

**Step 12. Edit `tests/pybot/ide/simulation.spec.ts`.** Make exactly the changes in this diff. Lines starting with `-` go, lines starting with `+` are added, lines starting with a space are context that must already be in the file.

```diff
--- a/tests/pybot/ide/simulation.spec.ts
+++ b/tests/pybot/ide/simulation.spec.ts
@@ -83,7 +83,7 @@
       'from pybot.v1 import memory\ndef main():\n    n = memory.get("n", 0) + 1\n    memory["n"] = n\n    return None\n'
     );

-    const stepButton = page.getByRole('button', { name: 'Step' });
+    const stepButton = page.getByRole('button', { name: 'Step', exact: true });
     for (let i = 0; i < 10; i += 1) {
       await stepButton.click();
     }
@@ -121,7 +121,7 @@

     await page.goto('./');
     await replaceEditorText(page, 'def main():\n    x = 1 // 0\n    return None\n');
-    await page.getByRole('button', { name: 'Step' }).click();
+    await page.getByRole('button', { name: 'Step', exact: true }).click();

     const consolePanel = page.getByRole('region', { name: 'Console' });
     await expect(consolePanel.getByText('FAULT', { exact: true })).toBeVisible();
```

**Step 13. Edit `pybot-docs/IDE.md`.** Make exactly the changes in this diff. Lines starting with `-` go, lines starting with `+` are added, lines starting with a space are context that must already be in the file.

```diff
--- a/pybot-docs/IDE.md
+++ b/pybot-docs/IDE.md
@@ -53,6 +53,19 @@
 | **Game log**             | The same Log as **Comms → Log** in the game (type filter, Copy), fed by every engine action the Steps cause, stamped in simulated time (`T+hh:mm:ss`). Keeps the newest 500 entries.                                                                          |
 | **Reference**            | Toggleable pane listing every live ship command, native query + cost, helper function, host global, and enforced VM limit, with quick links back to `/pybot-docs/`.                                                                                           |

+### Debugger: breakpoints and stepping
+
+Pause the open script part-way through a run and look inside it. The debugger runs against the test game and never changes the game, the clock or the saved memory.
+
+1. **Set breakpoints.** Click a line number in the editor, or put the cursor on a line and press **F9**. A tinted bar marks the line, and the script pauses just before that line runs. A breakpoint can pause on any statement inside a `def`; the **Breakpoints** list in the Debugger pane says so when a line cannot pause. A `breakpoint()` call from `pybot.v1.debug` pauses too. Breakpoints last until you reload the page.
+2. **Start.** **Debug** runs to the first breakpoint. **Step Into** pauses on the first line of `main()`. If the script ends without pausing, its result appears in the Console like a Trial run.
+3. **Move.** **Continue** runs to the next breakpoint. **Step Into** goes one statement, down into a call. **Step Over** goes one statement without stopping inside a call. **Step Out** runs until the current `def` returns. **Step Back** returns to the previous stop. **Stop** ends the session and keeps nothing.
+4. **Look.** The **Debugger** pane shows the **Call stack** (pick a call to see its variables and its line), the **Locals** of that call, the **Globals**, how much of each VM limit the run has used, your breakpoints, and the `watch` and `dump_memory` calls so far. **Memory** shows what the script has stored so far, marked _Paused, not saved_, with the keys that changed. **Console** shows the lines printed so far. **What the script sees** and **Engine truth** stay as they were, marked _Frozen while paused_.
+
+While the script is paused the editor is read-only, **Trial run** and **Step** are off, and breakpoints cannot change. Switching tab, loading a game or starting a new game ends the session.
+
+Each move runs `main()` again from the start with the same game state, memory and random numbers, and stops at the next point. The run is deterministic, so the stop is always the same, and it is how **Step Back** works.
+
 ## 2. Running Scripts In-Game (`Comms → PyBot`)

 Inside Space Exploration PWA, open the bottom drawer to **Comms → PyBot**:
```

## Checks for this PR

The files depend on each other, so run the fast loop (RULES.md section 4) **once, after step 13**, on every `.ts` and `.tsx` file this PR writes.

```bash
npx vitest run src/pybot-ide src/pybot/docsContract.test.ts
```

Expected: **257 tests passed** (5 of them in the new `Debugger.test.tsx`).

## PR-specific checks

```bash
npm run pybot:docs:check
npm run pybot-ide:build
PYBOT_IDE_PORT=4391 npx playwright test -c playwright.pybot-ide.config.ts --grep-invert deployed
```

- `pybot:docs:check` must end with `strict MkDocs build succeeded`.
- `pybot-ide:build` prints `PyBotIDE gzipped JS and CSS: <n> KB (soft budget 400 KB)`. Put the number in the PR description.
- Playwright: **15 passed**. The skipped `deployed` spec fails on Windows with `spawnSync npm ENOENT` before and after this work. If any other test fails, STOP and report it.
- The `simulation.spec.ts` diff in step 12 makes the existing `Step` lookups exact. Playwright matches names by substring, and `Step Into` and the other new buttons would otherwise match.
- Run `node scripts/guards/run.mjs`; `PASS pybot quality ratchet` must be present.

Commit message: `feat(pybot-ide): debug controls, Debugger pane and paused workbench`.

## Pull request description to use

Title: `feat(pybot-ide): debug controls, Debugger pane and paused workbench`

````markdown
Connects the debugger to the IDE. Debug and Step Into start a session; Continue, Step Into, Step Over, Step Out, Step Back and Stop move it. While paused the editor is read-only and tinted at the paused line, Trial run and Step are off, and a Debugger pane shows the call stack, locals, globals, limits used, breakpoints and debug calls. Memory shows the uncommitted memory and changed keys, the Console shows the lines printed so far, and the engine panes are marked frozen.

## Pull Request Explanation

```text
idle: [Debug] [Step Into]       paused: [Continue] [Step Into] [Step Over] [Step Out] [Step Back] [Stop]
EditorColumn: debug options = {breakpoints of the active script, setBreakpoints, tint line of the selected frame, locked = paused}
editor key includes the stop, so every move remounts the read-only editor with the new tint
bottom panes: when a session is open, the Debugger pane is added first
Memory / Console read from the session while paused; Engine truth and What the script sees get a "Frozen while paused" badge
```

```mermaid
flowchart TD
  B[DebugStrip buttons] --> C[commands.debugStart / debugMove / debugBack / debugStop]
  C --> R[ideReducer: debug session]
  R --> E[EditorColumn: locked editor + tint]
  R --> P[DebuggerPane: stack, locals, globals, limits, breakpoints, calls]
  R --> M[MemoryPane + ConsolePane: paused view]
  P -->|pick a frame| C2[commands.selectFrame] --> R
```

### Risks and gaps

- Debug runs against the current test game and never ticks the clock (a Trial-style run). Debugging a real Step is deferred.
- The editor remounts on every stop; scroll and undo history are lost, and the tinted line is scrolled into view. The editor is read-only then.
- Existing browser tests that looked up the `Step` button now use `exact: true`.
- No page-wide stepping shortcuts: they would need a document listener, which is an effect. F9 works inside the editor only.
- A breakpoint on a line that is not a statement inside a def is listed as "will not pause".

Built on Haiku 5.5 (PB-159).

## Code Review Bundle

(paste the output of the pr-audit-handoff skill here, run once)
````
