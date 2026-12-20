import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import type { IdeElement } from '../ui/element';
import { pythonIdeExtensions } from './pythonExtensions';

interface CodeEditorProps {
  readonly initialSource: string;
  readonly onEdit: (source: string) => void;
}

/**
 * Mounts CodeMirror once per `key`. This is the one counted ref callback of PyBotIDE (QUALITY.md, first
 * exception): CodeMirror owns the text, and the view is destroyed when the element goes away.
 */
export function CodeEditor({ initialSource, onEdit }: CodeEditorProps): IdeElement {
  return (
    <div
      className="min-h-64 flex-1 overflow-auto rounded-md border border-border text-sm"
      ref={(element: Readonly<HTMLDivElement> | null) => {
        if (element === null) {
          return;
        }
        const view = new EditorView({
          parent: element,
          state: EditorState.create({
            doc: initialSource,
            extensions: pythonIdeExtensions(onEdit),
          }),
        });
        return () => view.destroy();
      }}
    />
  );
}
