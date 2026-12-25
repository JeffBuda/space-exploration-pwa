import { defaultKeymap, indentLess, indentMore } from '@codemirror/commands';
import { python } from '@codemirror/lang-python';
import { bracketMatching, indentUnit, syntaxHighlighting } from '@codemirror/language';
import { linter, type Diagnostic as CmDiagnostic } from '@codemirror/lint';
import { EditorState, type Extension } from '@codemirror/state';
import { EditorView, highlightActiveLine, keymap, lineNumbers } from '@codemirror/view';
import { useState } from 'react';
import { checkPyBotScript } from '@/lib/pybotRuntime';
import { DARK_PYTHON_HIGHLIGHT, darkEditorTheme } from './pyBotEditorTheme';
import type { ScriptTarget } from '@/pybot/check/check';
import type { Diagnostic as PyBotDiagnostic } from '@/pybot/check/diagnostic';

const INDENT = '    ';
const CHECK_DELAY_MS = 250;

/** What a caller may do to the mounted editor besides typing in it. */
export interface CodeEditorHandle {
  /** Inserts after the caret or selection, deleting nothing, and moves the caret past the text. */
  readonly insertAtCaret: (text: string) => void;
}

export interface PyBotCodeEditorProps {
  readonly initialSource: string;
  readonly ariaLabel: string;
  readonly target?: ScriptTarget;
  readonly onChange: (next: string) => void;
  /** Called with the editor's handle once it is mounted, and with null when it unmounts. */
  readonly onHandle?: (handle: CodeEditorHandle | null) => void;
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

function handleOf(view: EditorView): CodeEditorHandle {
  return {
    insertAtCaret: (text) => {
      const at = view.state.selection.main.to;
      view.dispatch({
        changes: { from: at, insert: text },
        selection: { anchor: at + text.length },
        scrollIntoView: true,
      });
    },
  };
}

function createEditorMount(
  props: Pick<
    PyBotCodeEditorProps,
    'initialSource' | 'ariaLabel' | 'target' | 'onChange' | 'onHandle'
  >
): (element: HTMLDivElement) => () => void {
  const { initialSource, ariaLabel, target, onChange, onHandle } = props;
  return (element) => {
    const view = new EditorView({
      parent: element,
      state: EditorState.create({
        doc: initialSource,
        extensions: buildExtensions(ariaLabel, target, onChange),
      }),
    });
    onHandle?.(handleOf(view));
    return () => {
      onHandle?.(null);
      view.destroy();
    };
  };
}

/**
 * Lazy-loaded CodeMirror 6 Python editor for the in-game AutoPylot drawer.
 * Uses a React 19 ref callback (zero `useEffect`) and remounts cleanly via `key` on script switches.
 */
export default function PyBotCodeEditor(props: PyBotCodeEditorProps) {
  const [mountView] = useState(() => createEditorMount(props));
  return (
    <div
      ref={mountView}
      data-testid="pybot-source-editor"
      data-editor-kind="codemirror"
      className="min-h-48 overflow-hidden rounded-md border border-border/80 bg-background/70"
    />
  );
}
