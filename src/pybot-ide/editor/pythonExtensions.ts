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
import { EditorView, highlightActiveLine, keymap, lineNumbers } from '@codemirror/view';
import { problemsOf } from '../check/problems';
import { editorDiagnostics } from './editorDiagnostics';

const INDENT = '    ';
const CHECK_DELAY_MS = 300;

/** Tab over a cursor inserts the indent; over a selection it returns null so the lines are indented instead. */
export function tabInsertion(state: Readonly<EditorState>): Readonly<TransactionSpec> | null {
  return state.selection.main.empty ? state.replaceSelection(INDENT) : null;
}

/** Everything the IDE editor does with a script; `onEdit` receives the whole text after each change. */
export function pythonIdeExtensions(onEdit: (source: string) => void): Extension {
  return [
    lineNumbers(),
    highlightActiveLine(),
    bracketMatching(),
    python(),
    indentUnit.of(INDENT),
    syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
    keymap.of([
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
    ]),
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
