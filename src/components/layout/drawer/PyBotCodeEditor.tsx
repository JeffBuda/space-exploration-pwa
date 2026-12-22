import { defaultKeymap, indentLess, indentMore } from '@codemirror/commands';
import { python } from '@codemirror/lang-python';
import {
  bracketMatching,
  defaultHighlightStyle,
  indentUnit,
  syntaxHighlighting,
} from '@codemirror/language';
import { linter, type Diagnostic as CmDiagnostic } from '@codemirror/lint';
import {
  EditorState,
  StateField,
  type Extension,
  type Text,
  type TransactionSpec,
} from '@codemirror/state';
import {
  Decoration,
  EditorView,
  highlightActiveLine,
  keymap,
  lineNumbers,
  type DecorationSet,
} from '@codemirror/view';
import { useState } from 'react';
import { checkPyBotScript } from '@/lib/pybotRuntime';
import { cn } from '@/lib/utils';

const INDENT = '    ';
const LINT_DELAY_MS = 250;

export interface PyBotCodeEditorProps {
  readonly initialSource: string;
  readonly onChange: (source: string) => void;
  readonly faultLine?: number | null;
  readonly ariaLabel?: string;
  readonly className?: string;
}

function offsetOf(doc: Readonly<Text>, line: number, col: number): number {
  const lineNumber = Math.min(Math.max(line, 1), doc.lines);
  const info = doc.line(lineNumber);
  return info.from + Math.min(Math.max(col - 1, 0), info.length);
}

function toCmDiagnostics(doc: Readonly<Text>): readonly CmDiagnostic[] {
  const outcome = checkPyBotScript(doc.toString());
  if (outcome.ok) return [];
  return outcome.diagnostics.map((item) => {
    const from = offsetOf(doc, item.span.line, item.span.col);
    const to = Math.max(from, offsetOf(doc, item.span.endLine, item.span.endCol));
    return { from, to, severity: 'error', message: item.message, source: 'PyBot Check' };
  });
}

function faultLineExtension(faultLine: number | null | undefined): Extension {
  if (faultLine === null || faultLine === undefined || faultLine < 1) return [];
  const lineDecoration = Decoration.line({
    attributes: { class: 'cm-pybot-fault-line', 'data-fault-line': 'true' },
  });
  return StateField.define<DecorationSet>({
    create(state) {
      const clamped = Math.min(Math.max(faultLine, 1), state.doc.lines);
      return Decoration.set([lineDecoration.range(state.doc.line(clamped).from)]);
    },
    update(decorations, tr) {
      return tr.docChanged ? decorations.map(tr.changes) : decorations;
    },
    provide: (field) => EditorView.decorations.from(field),
  });
}

function editorTheme(): Extension {
  return EditorView.theme({
    '&': {
      color: 'var(--foreground)',
      backgroundColor: 'var(--background)',
      fontSize: '12px',
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    },
    '.cm-scroller': { overflow: 'auto', minHeight: 'inherit' },
    '.cm-content': { caretColor: 'var(--foreground)', padding: '6px 0' },
    '.cm-activeLine': { backgroundColor: 'color-mix(in srgb, var(--muted) 45%, transparent)' },
    '.cm-gutters': {
      backgroundColor: 'color-mix(in srgb, var(--muted) 60%, var(--background))',
      color: 'var(--muted-foreground)',
      borderRight: '1px solid var(--border)',
    },
    '.cm-activeLineGutter': { color: 'var(--foreground)' },
    '.cm-pybot-fault-line': {
      backgroundColor: 'color-mix(in srgb, var(--destructive) 22%, transparent)',
      boxShadow: 'inset 3px 0 0 var(--destructive)',
    },
  });
}

function pasteTabsAsSpaces(): Extension {
  return EditorView.domEventHandlers({
    paste: (event, view) => {
      const text = event.clipboardData?.getData('text/plain') ?? '';
      if (!text.includes('\t')) return false;
      event.preventDefault();
      view.dispatch(view.state.replaceSelection(text.split('\t').join(INDENT)));
      return true;
    },
  });
}

function tabInsertion(state: Readonly<EditorState>): Readonly<TransactionSpec> | null {
  return state.selection.main.empty ? state.replaceSelection(INDENT) : null;
}

function indentKeymap(): Extension {
  return keymap.of([
    {
      key: 'Tab',
      run: (view) => {
        const insertion = tabInsertion(view.state);
        if (insertion === null) return indentMore(view);
        view.dispatch(insertion);
        return true;
      },
    },
    { key: 'Shift-Tab', run: indentLess },
  ]);
}

function buildExtensions(
  onChange: (source: string) => void,
  faultLine: number | null | undefined,
  ariaLabel: string
): Extension {
  return [
    editorTheme(),
    EditorView.contentAttributes.of({ 'aria-label': ariaLabel }),
    lineNumbers(),
    highlightActiveLine(),
    bracketMatching(),
    pasteTabsAsSpaces(),
    python(),
    indentUnit.of(INDENT),
    syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
    indentKeymap(),
    keymap.of(defaultKeymap),
    linter((view) => toCmDiagnostics(view.state.doc), { delay: LINT_DELAY_MS }),
    faultLineExtension(faultLine),
    EditorView.updateListener.of((update) => {
      if (update.docChanged) onChange(update.state.doc.toString());
    }),
  ];
}

function createEditorMount(
  initialSource: string,
  onChange: (source: string) => void,
  faultLine: number | null | undefined,
  ariaLabel: string
): (element: HTMLDivElement | null) => (() => void) | undefined {
  return (element) => {
    if (element === null) return undefined;
    const view = new EditorView({
      parent: element,
      state: EditorState.create({
        doc: initialSource,
        extensions: buildExtensions(onChange, faultLine, ariaLabel),
      }),
    });
    return () => {
      view.destroy();
    };
  };
}

/**
 * Lazy-loaded in-game CodeMirror 6 Python editor chunk (`PyBotCodeEditor-*.js`).
 * Uses the zero-`useEffect` ref-callback mount pattern so `effectBudget` stays at zero.
 * Remount via `key` whenever the caller swaps scripts or reverts source text.
 */
export default function PyBotCodeEditor({
  initialSource,
  onChange,
  faultLine = null,
  ariaLabel = 'Python script editor',
  className,
}: PyBotCodeEditorProps) {
  const [mountView] = useState(() =>
    createEditorMount(initialSource, onChange, faultLine, ariaLabel)
  );
  return (
    <div
      data-testid="pybot-codemirror"
      className={cn(
        'min-h-[180px] overflow-hidden rounded-lg border border-border bg-background',
        className
      )}
      ref={mountView}
    />
  );
}
