import { defaultKeymap, indentLess, indentMore } from '@codemirror/commands';
import { python } from '@codemirror/lang-python';
import {
  bracketMatching,
  defaultHighlightStyle,
  HighlightStyle,
  indentUnit,
  syntaxHighlighting,
} from '@codemirror/language';
import { linter, type Diagnostic as CmDiagnostic } from '@codemirror/lint';
import { EditorState, type Extension } from '@codemirror/state';
import { EditorView, highlightActiveLine, keymap, lineNumbers } from '@codemirror/view';
import { useState } from 'react';
import { checkPyBotScript } from '@/lib/pybotRuntime';
import type { ScriptTarget } from '@/pybot/check/check';
import type { Diagnostic as PyBotDiagnostic } from '@/pybot/check/diagnostic';

const INDENT = '    ';
const CHECK_DELAY_MS = 250;

export interface PyBotCodeEditorProps {
  readonly initialSource: string;
  readonly ariaLabel: string;
  readonly target?: ScriptTarget;
  readonly onChange: (next: string) => void;
}

const DARK_COLOR_MAP: Readonly<Record<string, string>> = Object.freeze({
  '#404740': '#94a3b8', // meta / punctuation
  '#708': '#c084fc', // keywords (from, import, def, if, return)
  '#219': '#fb923c', // atoms / booleans / None
  '#164': '#fbbf24', // numbers
  '#a11': '#6ee7b7', // strings
  '#e40': '#34d399', // special strings / escapes
  '#00f': '#38bdf8', // variable definitions / functions
  '#30a': '#f472b6', // local variables / types
  '#085': '#2dd4bf', // class / type names
  '#167': '#67e8f9', // properties / attributes
  '#256': '#93c5fd', // standard names
  '#00c': '#60a5fa', // builtins / operators
  '#940': '#64748b', // comments
  '#f00': '#f87171', // invalid tokens
});

const DARK_PYTHON_HIGHLIGHT = HighlightStyle.define(
  defaultHighlightStyle.specs.map((spec) => {
    const rawColor = typeof spec.color === 'string' ? spec.color : undefined;
    const mappedColor = rawColor !== undefined ? DARK_COLOR_MAP[rawColor] : undefined;
    if (rawColor === '#708') {
      return { ...spec, color: mappedColor ?? '#c084fc', fontWeight: '600' };
    }
    if (rawColor === '#940') {
      return { ...spec, color: mappedColor ?? '#64748b', fontStyle: 'italic' };
    }
    return mappedColor !== undefined ? { ...spec, color: mappedColor } : spec;
  })
);

function darkEditorTheme(): Extension {
  return EditorView.theme(
    {
      '&': {
        color: '#e2e8f0',
        backgroundColor: 'rgba(2, 6, 23, 0.72)',
        fontSize: '12px',
        lineHeight: '1.6',
      },
      '.cm-scroller': {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        maxHeight: '18rem',
        overflow: 'auto',
      },
      '.cm-content': {
        caretColor: '#38bdf8',
        padding: '8px 0',
      },
      '.cm-cursor, .cm-dropCursor': {
        borderLeftColor: '#38bdf8',
      },
      '.cm-activeLine': {
        backgroundColor: 'rgba(148, 163, 184, 0.08)',
      },
      '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': {
        backgroundColor: 'rgba(56, 189, 248, 0.24)',
      },
      '.cm-gutters': {
        backgroundColor: 'rgba(15, 23, 42, 0.85)',
        color: '#64748b',
        borderRight: '1px solid rgba(148, 163, 184, 0.16)',
      },
      '.cm-activeLineGutter': {
        backgroundColor: 'rgba(148, 163, 184, 0.14)',
        color: '#cbd5e1',
      },
      '.cm-matchingBracket': {
        backgroundColor: 'rgba(56, 189, 248, 0.22)',
        outline: '1px solid rgba(56, 189, 248, 0.5)',
      },
    },
    { dark: true }
  );
}

function toCmDiagnostics(
  doc: EditorState['doc'],
  diagnostics: readonly PyBotDiagnostic[]
): readonly CmDiagnostic[] {
  return diagnostics.map((item) => {
    const startLineNum = Math.min(Math.max(1, item.span.line), doc.lines);
    const endLineNum = Math.min(Math.max(startLineNum, item.span.endLine), doc.lines);
    const startLine = doc.line(startLineNum);
    const endLine = doc.line(endLineNum);
    const from = Math.min(startLine.from + Math.max(0, item.span.col - 1), startLine.to);
    const rawTo = Math.min(endLine.from + Math.max(0, item.span.endCol - 1), endLine.to);
    const to = Math.max(from + 1, rawTo);
    return {
      from,
      to: Math.min(to, doc.length),
      severity: 'error',
      message: item.message,
    };
  });
}

function pasteTabsAsSpaces(): Extension {
  return EditorView.domEventHandlers({
    paste: (event, view) => {
      const text = event.clipboardData?.getData('text/plain') ?? '';
      if (!text.includes('\t')) {
        return false;
      }
      event.preventDefault();
      view.dispatch(view.state.replaceSelection(text.split('\t').join(INDENT)));
      return true;
    },
  });
}

function indentKeymap(): Extension {
  return keymap.of([
    {
      key: 'Tab',
      run: (view) => {
        if (!view.state.selection.main.empty) {
          return indentMore(view);
        }
        view.dispatch(view.state.replaceSelection(INDENT));
        return true;
      },
    },
    { key: 'Shift-Tab', run: indentLess },
  ]);
}

function buildExtensions(
  ariaLabel: string,
  target: ScriptTarget | undefined,
  onChange: (next: string) => void
): readonly Extension[] {
  return [
    darkEditorTheme(),
    EditorView.contentAttributes.of({ 'aria-label': ariaLabel, spellcheck: 'false' }),
    lineNumbers(),
    highlightActiveLine(),
    bracketMatching(),
    pasteTabsAsSpaces(),
    python(),
    indentUnit.of(INDENT),
    syntaxHighlighting(DARK_PYTHON_HIGHLIGHT),
    indentKeymap(),
    keymap.of(defaultKeymap),
    linter(
      (view) => {
        const outcome = checkPyBotScript(view.state.doc.toString(), undefined, target);
        return outcome.ok ? [] : toCmDiagnostics(view.state.doc, outcome.diagnostics);
      },
      { delay: CHECK_DELAY_MS }
    ),
    EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        onChange(update.state.doc.toString());
      }
    }),
  ];
}

function createEditorMount(
  initialSource: string,
  ariaLabel: string,
  target: ScriptTarget | undefined,
  onChange: (next: string) => void
): (element: HTMLDivElement) => () => void {
  return (element) => {
    const view = new EditorView({
      parent: element,
      state: EditorState.create({
        doc: initialSource,
        extensions: buildExtensions(ariaLabel, target, onChange),
      }),
    });
    return () => {
      view.destroy();
    };
  };
}

/**
 * Lazy-loaded CodeMirror 6 Python editor for the in-game AutoPylot drawer.
 * Uses a React 19 ref callback (zero `useEffect`) and remounts cleanly via `key` on script switches.
 */
export default function PyBotCodeEditor(props: PyBotCodeEditorProps) {
  const { initialSource, ariaLabel, target, onChange } = props;
  const [mountView] = useState(() => createEditorMount(initialSource, ariaLabel, target, onChange));
  return (
    <div
      ref={mountView}
      data-testid="pybot-source-editor"
      data-editor-kind="codemirror"
      className="min-h-48 overflow-hidden rounded-md border border-border/80 bg-background/70"
    />
  );
}
