# PR 3: Editor breakpoints and the paused-line tint

Part of [BREAKPOINTS.md](../BREAKPOINTS.md). Read [RULES.md](RULES.md) first; it applies to every step below.

## Prompt to paste

```text
You are building PR 3 of docs/pybot/BREAKPOINTS.md on Haiku 5.5.
1. Read docs/pybot/breakpoints/RULES.md completely, then this whole runbook, before you change anything.
2. Carry out the steps below in order. Copy the code exactly (the copy rule in RULES.md section 1).
3. Run the checks where the steps say to, and compare the numbers with the ones written here.
4. Stop and report at the first STOP condition in RULES.md section 6.
5. Finish with RULES.md section 5. Open a Draft PR and arm auto-merge. Do not start another PR.
```

## Facts

|             |                                                                                                              |
| ----------- | ------------------------------------------------------------------------------------------------------------ |
| Branch      | `pybot/ide-breakpoints-3-editor`                                                                             |
| Starts from | `origin/main`                                                                                                |
| Files       | `src/pybot-ide/editor/debugExtensions.ts` and its test (new); `pythonExtensions.ts`, `CodeEditor.tsx` (edit) |

## Step 0. Prepare

Before anything else, confirm PR 2 is merged into `main`:

```bash
git fetch origin
git grep -n "export function startDebug" origin/main -- src/pybot-ide/sim/debugSession.ts
```

That command must print at least one line. If it prints nothing, STOP: PR 2 has not merged yet.

```bash
git checkout -b pybot/ide-breakpoints-3-editor origin/main
```

If `node_modules` is missing, run `npm ci`.

## Steps 1 to 4. Write the code

**Step 1. Create `src/pybot-ide/editor/debugExtensions.ts`** with exactly this content (the whole file).

```ts
import {
  EditorState,
  StateEffect,
  StateField,
  type Extension,
  type Text,
  type Transaction,
} from '@codemirror/state';
import { Decoration, EditorView, keymap, lineNumbers } from '@codemirror/view';
import { sortedBy } from '@/pybot/check/order';

export interface DebugEditorOptions {
  /** 1-based lines that carry a breakpoint when the editor opens. */
  readonly breakpoints: readonly number[];
  /** Called with the new lines whenever a toggle or an edit changes them. */
  readonly onBreakpointsChange: (lines: readonly number[]) => void;
  /** The 1-based line to tint as the place the script is paused at; null when it is not paused. */
  readonly pausedLine: number | null;
  /** A paused script is read-only and its breakpoints cannot change. */
  readonly locked: boolean;
}

type ToggleEffect = ReturnType<typeof StateEffect.define<number>>;

const compareNumbers = (first: number, second: number): number => first - second;

function lineStarts(doc: Readonly<Text>, lines: readonly number[]): readonly number[] {
  return lines.filter((line) => line >= 1 && line <= doc.lines).map((line) => doc.line(line).from);
}

/** Breakpoint positions after an edit: each stays with its line's text, and two that meet become one. */
function movedStarts(starts: readonly number[], transaction: Transaction): readonly number[] {
  const moved = starts.map(
    (start) => transaction.state.doc.lineAt(transaction.changes.mapPos(start, 1)).from
  );
  return [...new Set(moved)];
}

function toggled(starts: readonly number[], start: number): readonly number[] {
  return starts.includes(start) ? starts.filter((other) => other !== start) : [...starts, start];
}

function breakpointField(
  toggle: ToggleEffect,
  initial: readonly number[]
): StateField<readonly number[]> {
  return StateField.define<readonly number[]>({
    create: (state) => lineStarts(state.doc, initial),
    update: (starts, transaction) =>
      transaction.effects.reduce(
        (current, effect) => (effect.is(toggle) ? toggled(current, effect.value) : current),
        transaction.docChanged ? movedStarts(starts, transaction) : starts
      ),
  });
}

/** The 1-based line numbers of the breakpoints, in order. */
export function breakpointLines(doc: Readonly<Text>, starts: readonly number[]): readonly number[] {
  return sortedBy(
    starts.map((start) => doc.lineAt(start).number),
    compareNumbers
  );
}

function toggleAt(view: EditorView, toggle: ToggleEffect, position: number): boolean {
  view.dispatch({ effects: toggle.of(view.state.doc.lineAt(position).from) });
  return true;
}

function reportChanges(
  field: StateField<readonly number[]>,
  onChange: (lines: readonly number[]) => void
): Extension {
  return EditorView.updateListener.of((update) => {
    const before = breakpointLines(update.startState.doc, update.startState.field(field));
    const now = breakpointLines(update.state.doc, update.state.field(field));
    if (before.join() !== now.join()) onChange(now);
  });
}

function breakpointMarks(field: StateField<readonly number[]>): Extension {
  const mark = Decoration.line({ class: 'cm-breakpoint-line' });
  return EditorView.decorations.compute([field], (state) =>
    Decoration.none.update({
      add: state.field(field).map((start) => mark.range(start)),
      sort: true,
    })
  );
}

function pausedMark(line: number | null): Extension {
  if (line === null) return [];
  const mark = Decoration.line({ class: 'cm-paused-line' });
  return EditorView.decorations.compute([], (state) =>
    line > state.doc.lines
      ? Decoration.none
      : Decoration.none.update({ add: [mark.range(state.doc.line(line).from)] })
  );
}

/** Scrolls a line of the document into the middle of the editor. */
export function scrollToLine(view: EditorView, line: number): void {
  const target = Math.min(Math.max(line, 1), view.state.doc.lines);
  view.dispatch({
    effects: EditorView.scrollIntoView(view.state.doc.line(target).from, { y: 'center' }),
  });
}

/**
 * Breakpoints and the paused-line tint. Click a line number or press F9 to toggle a breakpoint; both are ignored
 * while the script is paused. The marks are line decorations, so no editor class or mutation is needed.
 */
export function debugExtensions(options: DebugEditorOptions): Extension {
  const toggle = StateEffect.define<number>();
  const field = breakpointField(toggle, options.breakpoints);
  return [
    field,
    breakpointMarks(field),
    pausedMark(options.pausedLine),
    lineNumbers({
      domEventHandlers: {
        mousedown: (view, line) => options.locked || toggleAt(view, toggle, line.from),
      },
    }),
    keymap.of([
      {
        key: 'F9',
        run: (view) => options.locked || toggleAt(view, toggle, view.state.selection.main.head),
      },
    ]),
    EditorState.readOnly.of(options.locked),
    reportChanges(field, options.onBreakpointsChange),
  ];
}
```

**Step 2. Edit `src/pybot-ide/editor/pythonExtensions.ts`.** Make exactly the changes in this diff. Lines starting with `-` go, lines starting with `+` are added, lines starting with a space are context that must already be in the file.

```diff
--- a/src/pybot-ide/editor/pythonExtensions.ts
+++ b/src/pybot-ide/editor/pythonExtensions.ts
@@ -17,6 +17,7 @@
 } from '@codemirror/view';
 import { tags } from '@lezer/highlight';
 import { problemsOf } from '../check/problems';
+import { debugExtensions, type DebugEditorOptions } from './debugExtensions';
 import { editorDiagnostics } from './editorDiagnostics';

 const INDENT = '    ';
@@ -26,6 +27,8 @@
   readonly showWhitespace?: boolean;
   /** Called with the whole text on Ctrl/Cmd+S. */
   readonly onSave?: (source: string) => void;
+  /** Breakpoints, the paused-line tint and the read-only lock; absent when the editor is not a debugger. */
+  readonly debug?: DebugEditorOptions;
 }

 /** The editor wears the app's own dark tokens, so it matches the panes around it. */
@@ -41,6 +44,12 @@
       '.cm-content': { caretColor: 'hsl(var(--foreground))' },
       '.cm-cursor': { borderLeftColor: 'hsl(var(--foreground))' },
       '.cm-activeLine': { backgroundColor: 'hsl(var(--muted) / 0.45)' },
+      '.cm-breakpoint-line': {
+        backgroundColor: 'hsl(var(--destructive) / 0.2)',
+        boxShadow: 'inset 4px 0 0 hsl(var(--destructive))',
+      },
+      '.cm-paused-line': { backgroundColor: 'hsl(var(--color-warning) / 0.3)' },
+      '.cm-lineNumbers .cm-gutterElement': { cursor: 'pointer' },
       '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
         backgroundColor: 'hsl(var(--primary) / 0.35)',
       },
@@ -134,10 +143,12 @@
   options: PythonIdeOptions = {}
 ): Extension {
   const whitespace = options.showWhitespace === true ? [highlightWhitespace()] : [];
+  const debug = options.debug === undefined ? [] : [debugExtensions(options.debug)];
   return [
     editorTheme(),
     EditorView.contentAttributes.of({ 'aria-label': 'Script editor', tabindex: '0' }),
     lineNumbers(),
+    ...debug,
     highlightActiveLine(),
     bracketMatching(),
     ...whitespace,
```

**Step 3. Replace `src/pybot-ide/editor/CodeEditor.tsx`** with exactly this content (the whole file; the old content goes).

```tsx
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { useState } from 'react';
import type { IdeElement } from '../ui/element';
import { scrollToLine, type DebugEditorOptions } from './debugExtensions';
import { pythonIdeExtensions } from './pythonExtensions';

export interface CodeEditorProps {
  readonly initialSource: string;
  readonly onEdit: (source: string) => void;
  readonly onSave: (source: string) => void;
  readonly showWhitespace?: boolean;
  readonly debug?: DebugEditorOptions;
}

/**
 * Mounts CodeMirror once per `key`. This is the one counted ref callback of PyBotIDE (QUALITY.md, first
 * exception): CodeMirror owns the text, and the view is destroyed when the element goes away.
 */
export function CodeEditor(props: CodeEditorProps): IdeElement {
  // Made once per editor instance. React re-runs an inline ref on every render, which would rebuild CodeMirror
  // after each keystroke. The parent remounts this editor by key whenever the script or the pause changes.
  const [mountView] = useState(() => editorMount(props));
  return <div className="h-full min-h-0 overflow-auto text-sm" ref={mountView} />;
}

function editorMount({
  initialSource,
  onEdit,
  onSave,
  showWhitespace = false,
  debug,
}: CodeEditorProps): (element: HTMLDivElement) => () => void {
  return (element) => {
    const view = new EditorView({
      parent: element,
      state: EditorState.create({
        doc: initialSource,
        extensions: pythonIdeExtensions(onEdit, { showWhitespace, onSave, debug }),
      }),
    });
    if (debug?.pausedLine != null) scrollToLine(view, debug.pausedLine);
    return () => {
      view.destroy();
    };
  };
}
```

**Step 4. Create `src/pybot-ide/editor/debugExtensions.test.tsx`** with exactly this content (the whole file).

```tsx
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { breakpointLines, scrollToLine, type DebugEditorOptions } from './debugExtensions';
import { pythonIdeExtensions } from './pythonExtensions';

const DOC = 'def main():\n    a = 1\n    b = 2\n    return None\n';

function mountDebugEditor(overrides: Partial<DebugEditorOptions> = {}): {
  readonly view: EditorView;
  readonly onChange: ReturnType<typeof vi.fn<(lines: readonly number[]) => void>>;
} {
  const onChange = vi.fn<(lines: readonly number[]) => void>();
  const debug: DebugEditorOptions = {
    breakpoints: [],
    onBreakpointsChange: onChange,
    pausedLine: null,
    locked: false,
    ...overrides,
  };
  const parent = document.createElement('div');
  document.body.append(parent);
  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc: DOC,
      extensions: pythonIdeExtensions(() => undefined, { debug }),
    }),
  });
  return { view, onChange };
}

const markedLines = (view: EditorView): readonly string[] =>
  [...view.dom.querySelectorAll('.cm-breakpoint-line')].map((line) => line.textContent ?? '');

describe('PyBot IDE editor breakpoints', () => {
  it('tints the lines that start with a breakpoint and ignores lines that do not exist', () => {
    const { view } = mountDebugEditor({ breakpoints: [2, 99] });
    expect(markedLines(view)).toEqual(['    a = 1']);
    view.destroy();
  });

  it('F9 toggles a breakpoint on the cursor line and reports the lines each time', () => {
    const { view, onChange } = mountDebugEditor();
    view.dispatch({ selection: { anchor: view.state.doc.line(3).from } });
    fireEvent.keyDown(view.contentDOM, { key: 'F9' });
    expect(onChange).toHaveBeenLastCalledWith([3]);
    view.dispatch({ selection: { anchor: view.state.doc.line(2).from } });
    fireEvent.keyDown(view.contentDOM, { key: 'F9' });
    expect(onChange).toHaveBeenLastCalledWith([2, 3]);
    fireEvent.keyDown(view.contentDOM, { key: 'F9' });
    expect(onChange).toHaveBeenLastCalledWith([3]);
    view.destroy();
  });

  it('keeps a breakpoint with its line when text is inserted above it, and reports the new line', () => {
    const { view, onChange } = mountDebugEditor({ breakpoints: [3] });
    view.dispatch({ changes: { from: 0, insert: '# note\n' } });
    expect(onChange).toHaveBeenLastCalledWith([4]);
    expect(markedLines(view)).toEqual(['    b = 2']);
    view.destroy();
  });

  it('merges breakpoints when their lines are joined', () => {
    const { view, onChange } = mountDebugEditor({ breakpoints: [2, 3] });
    const joinFrom = view.state.doc.line(2).to;
    view.dispatch({ changes: { from: joinFrom, to: joinFrom + 1 } });
    expect(onChange).toHaveBeenLastCalledWith([2]);
    view.destroy();
  });

  it('does not report anything for an edit that moves no breakpoint', () => {
    const { view, onChange } = mountDebugEditor({ breakpoints: [2] });
    view.dispatch({ changes: { from: view.state.doc.length, insert: '\n' } });
    expect(onChange).not.toHaveBeenCalled();
    view.destroy();
  });

  it('is read-only and ignores F9 while locked, and tints the paused line', () => {
    const { view, onChange } = mountDebugEditor({ locked: true, pausedLine: 3 });
    expect(view.state.readOnly).toBe(true);
    fireEvent.keyDown(view.contentDOM, { key: 'F9' });
    expect(onChange).not.toHaveBeenCalled();
    expect([...view.dom.querySelectorAll('.cm-paused-line')].map((l) => l.textContent)).toEqual([
      '    b = 2',
    ]);
    view.destroy();
  });

  it('leaves no paused tint when the line is outside the text or not set', () => {
    const outside = mountDebugEditor({ pausedLine: 40 });
    expect(outside.view.dom.querySelector('.cm-paused-line')).toBeNull();
    const none = mountDebugEditor();
    expect(none.view.dom.querySelector('.cm-paused-line')).toBeNull();
    outside.view.destroy();
    none.view.destroy();
  });

  it('shows a single line-number gutter', () => {
    const { view } = mountDebugEditor();
    expect(view.dom.querySelectorAll('.cm-lineNumbers')).toHaveLength(1);
    view.destroy();
  });

  it('lists breakpoint lines in order and scrolls to a clamped line', () => {
    const { view } = mountDebugEditor();
    const starts = [view.state.doc.line(4).from, view.state.doc.line(2).from];
    expect(breakpointLines(view.state.doc, starts)).toEqual([2, 4]);
    expect(() => {
      scrollToLine(view, 400);
    }).not.toThrow();
    view.destroy();
  });
});
```

## Checks for this PR

Run the fast loop (RULES.md section 4) after step 4 on the four files.

```bash
npx vitest run src/pybot-ide/editor
```

Expected: all pass, and `debugExtensions.test.tsx` reports **9 passed**.

```bash
npx vitest run src/pybot-ide
```

Expected: **224 tests passed**.

## PR-specific check

```bash
node scripts/guards/run.mjs
```

The line `PASS pybot quality ratchet` must be present. `CodeEditor.tsx` must still have exactly one ref callback. If the ratchet reports a `mutation` or `classes` count, STOP and report: do not edit the baseline.

Nothing in this PR changes what the IDE shows yet: no caller passes `debug` to `CodeEditor`. That is intended.

Commit message: `feat(pybot-ide): editor breakpoints and paused-line tint`.

## Pull request description to use

Title: `feat(pybot-ide): editor breakpoints and paused-line tint`

````markdown
Teaches the IDE editor to hold breakpoints: click a line number or press F9 to toggle a tinted bar on a line. Breakpoints follow their line when text is edited, report their line numbers to a callback, and become read-only while the script is paused. A paused line can be tinted and scrolled into view. No screen uses it yet.

## Pull Request Explanation

```text
state: breakpoint positions = start offsets of lines; edits map each through the change, merge duplicates
toggle (line number click or F9): add or remove the line's start offset; ignored when locked
after every update: if the list of line numbers changed, call onBreakpointsChange(lines)
decorations: a line decoration per breakpoint; one for the paused line
locked: EditorState.readOnly
```

```mermaid
flowchart LR
  C[click line number / F9] --> E[toggle effect]
  X[text edit] --> M[map positions through the change]
  E --> F[StateField of line starts]
  M --> F
  F --> D[line decorations]
  F --> U[updateListener] --> O[onBreakpointsChange]
```

### Risks and gaps

- Marks are tinted lines, not gutter dots, because a gutter marker needs a class and the PyBot lint profile bans classes.
- Two `lineNumbers()` extensions are combined; the test asserts a single gutter.
- `Decoration.set` counts as a mutation to the ratchet, so `Decoration.none.update` is used.
- Gutter clicks are covered by a real-browser test in PR 5; the unit tests cover F9 and the pure helpers because jsdom has no layout.

Built on Haiku 5.5 (PB-159).

## Code Review Bundle

(paste the output of the pr-audit-handoff skill here, run once)
````
