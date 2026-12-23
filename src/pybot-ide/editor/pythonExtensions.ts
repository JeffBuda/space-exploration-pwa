import { defaultKeymap, indentLess, indentMore } from '@codemirror/commands';
import { python } from '@codemirror/lang-python';
import {
  bracketMatching,
  HighlightStyle,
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
import { tags } from '@lezer/highlight';
import { problemsOf } from '../check/problems';
import { editorDiagnostics } from './editorDiagnostics';

const INDENT = '    ';
const CHECK_DELAY_MS = 300;

export interface PythonIdeOptions {
  readonly showWhitespace?: boolean;
  /** Called with the whole text on Ctrl/Cmd+S. */
  readonly onSave?: (source: string) => void;
}

/** The editor wears the app's own dark tokens, so it matches the panes around it. */
function editorTheme(): Extension {
  return EditorView.theme(
    {
      '&': {
        color: 'hsl(var(--foreground))',
        backgroundColor: 'hsl(var(--background))',
        height: '100%',
      },
      '.cm-scroller': { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' },
      '.cm-content': { caretColor: 'hsl(var(--foreground))' },
      '.cm-cursor': { borderLeftColor: 'hsl(var(--foreground))' },
      '.cm-activeLine': { backgroundColor: 'hsl(var(--muted) / 0.45)' },
      '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
        backgroundColor: 'hsl(var(--primary) / 0.35)',
      },
      '.cm-gutters': {
        backgroundColor: 'hsl(var(--muted) / 0.35)',
        color: 'hsl(var(--muted-foreground))',
        borderRight: '1px solid hsl(var(--border))',
      },
      '.cm-activeLineGutter': {
        backgroundColor: 'hsl(var(--muted))',
        color: 'hsl(var(--foreground))',
      },
      '.cm-tooltip': {
        backgroundColor: 'hsl(var(--popover))',
        color: 'hsl(var(--popover-foreground))',
        border: '1px solid hsl(var(--border))',
      },
    },
    { dark: true }
  );
}

function darkHighlight(): HighlightStyle {
  return HighlightStyle.define([
    { tag: [tags.keyword, tags.controlKeyword, tags.operatorKeyword], color: '#c4a7ff' },
    { tag: [tags.string, tags.special(tags.string)], color: '#a5e08f' },
    { tag: [tags.number, tags.bool, tags.null], color: '#ffb86b' },
    { tag: [tags.comment, tags.lineComment], color: '#7d8aa3', fontStyle: 'italic' },
    {
      tag: [tags.function(tags.variableName), tags.definition(tags.variableName)],
      color: '#7ccbff',
    },
    { tag: [tags.className, tags.typeName], color: '#ffd479' },
    { tag: [tags.self, tags.propertyName], color: '#ff9fb0' },
    { tag: tags.invalid, color: '#ff6b6b' },
  ]);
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

function saveKeymap(onSave: ((source: string) => void) | undefined): Extension {
  return keymap.of([
    {
      key: 'Mod-s',
      preventDefault: true,
      run: (view) => {
        onSave?.(view.state.doc.toString());
        return true;
      },
    },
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
    EditorView.contentAttributes.of({ 'aria-label': 'Script editor', tabindex: '0' }),
    lineNumbers(),
    highlightActiveLine(),
    bracketMatching(),
    ...whitespace,
    pasteTabsAsSpaces(),
    python(),
    indentUnit.of(INDENT),
    syntaxHighlighting(darkHighlight()),
    saveKeymap(options.onSave),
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
