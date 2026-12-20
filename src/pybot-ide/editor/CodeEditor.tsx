import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { useState } from 'react';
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
  // Made once per editor instance. React re-runs an inline ref on every render, which would rebuild CodeMirror
  // after each keystroke. The parent remounts this editor by key whenever the script changes.
  const [mountView] = useState(() => editorMount(initialSource, onEdit));
  return (
    <div
      className="min-h-64 flex-1 overflow-auto rounded-md border border-border text-sm"
      ref={mountView}
    />
  );
}

function editorMount(
  initialSource: string,
  onEdit: (source: string) => void
): (element: HTMLDivElement) => () => void {
  return (element) => {
    const view = new EditorView({
      parent: element,
      state: EditorState.create({
        doc: initialSource,
        extensions: pythonIdeExtensions(onEdit),
      }),
    });
    return () => {
      view.destroy();
    };
  };
}
