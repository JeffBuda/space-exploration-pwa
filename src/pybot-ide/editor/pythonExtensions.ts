import { defaultKeymap, indentLess, indentMore } from '@codemirror/commands';
import { python } from '@codemirror/lang-python';
import {
  bracketMatching,
  defaultHighlightStyle,
  indentUnit,
  syntaxHighlighting,
} from '@codemirror/language';
import { linter } from '@codemirror/lint';
import type { EditorState, Extension, TransactionSpec } from '@codemirror/state';
import {
  EditorView,
  highlightActiveLine,
  highlightWhitespace,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import { problemsOf } from '../check/problems';
import { editorDiagnostics } from './editorDiagnostics';

const INDENT = '    ';
const CHECK_DELAY_MS = 300;

export interface PythonIdeOptions {
  readonly showWhitespace?: boolean;
}

function editorTheme(): Extension {
  return EditorView.theme({
    '&': { color: '#0f172a', backgroundColor: '#ffffff' },
    '.cm-content': { caretColor: '#0f172a' },
    '.cm-activeLine': { backgroundColor: '#f1f5f9' },
    '.cm-gutters': {
      backgroundColor: '#f8fafc',
      color: '#334155',
      borderRight: '1px solid #cbd5e1',
    },
    '.cm-activeLineGutter': { backgroundColor: '#e2e8f0', color: '#0f172a' },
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
        const insertion = tabInsertion(view.state);
        if (insertion === null) {
          return indentMore(view);
        }
        view.dispatch(insertion);
        return true;
      },
    },
    { key: 'Shift-Tab', run: indentLess },
  ]);
}

/** Tab over a cursor inserts the indent; over a selection it returns null so the lines are indented instead. */
export function tabInsertion(state: Readonly<EditorState>): Readonly<TransactionSpec> | null {
  return state.selection.main.empty ? state.replaceSelection(INDENT) : null;
}

/** Everything the IDE editor does with a script; `onEdit` receives the whole text after each change. */
export function pythonIdeExtensions(
  onEdit: (source: string) => void,
  options: PythonIdeOptions = {}
): Extension {
  const whitespace = options.showWhitespace === true ? [highlightWhitespace()] : [];
  return [
    editorTheme(),
    EditorView.contentAttributes.of({ 'aria-label': 'Script editor' }),
    lineNumbers(),
    highlightActiveLine(),
    bracketMatching(),
    ...whitespace,
    pasteTabsAsSpaces(),
    python(),
    indentUnit.of(INDENT),
    syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
    indentKeymap(),
    keymap.of(defaultKeymap),
    linter((view) => editorDiagnostics(view.state.doc, problemsOf(view.state.doc.toString())), {
      delay: CHECK_DELAY_MS,
    }),
    EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        onEdit(update.state.doc.toString());
      }
    }),
  ];
}
