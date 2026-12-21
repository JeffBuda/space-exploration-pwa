import { diagnosticCount, forceLinting } from '@codemirror/lint';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { fireEvent, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { pythonIdeExtensions, type PythonIdeOptions } from './pythonExtensions';

function mountEditor(
  doc: string,
  onEdit: (source: string) => void,
  options?: PythonIdeOptions
): EditorView {
  const parent = document.createElement('div');
  document.body.append(parent);
  return new EditorView({
    parent,
    state: EditorState.create({ doc, extensions: pythonIdeExtensions(onEdit, options) }),
  });
}

describe('PyBot IDE editor behaviour', () => {
  it('Tab over a cursor inserts four spaces in the live editor', () => {
    const view = mountEditor('ab', () => undefined);
    view.dispatch({ selection: { anchor: 1 } });
    fireEvent.keyDown(view.contentDOM, { key: 'Tab' });
    expect(view.state.doc.toString()).toBe('a    b');
    view.destroy();
  });

  it('Tab over a selection indents the selected line instead of inserting at the cursor', () => {
    const view = mountEditor('ab', () => undefined);
    view.dispatch({ selection: { anchor: 0, head: 2 } });
    fireEvent.keyDown(view.contentDOM, { key: 'Tab' });
    expect(view.state.doc.toString().startsWith('    ')).toBe(true);
    view.destroy();
  });

  it('converts pasted tabs into four spaces', () => {
    const view = mountEditor('', () => undefined);
    const clipboardData = {
      getData: (format: string) => (format === 'text/plain' ? 'a\tb\n\tc' : ''),
    };
    const pasted = fireEvent.paste(view.contentDOM, { clipboardData });
    expect(pasted).toBe(false);
    expect(view.state.doc.toString()).toBe('a    b\n    c');
    view.destroy();
  });

  it('enables whitespace highlight decorations when showWhitespace is true', () => {
    const withoutWhitespace = mountEditor('a b', () => undefined);
    const withWhitespace = mountEditor('a b', () => undefined, { showWhitespace: true });
    expect(withoutWhitespace.dom.querySelector('.cm-highlightSpace')).toBeNull();
    expect(withWhitespace.dom.querySelector('.cm-highlightSpace')).not.toBeNull();
    withoutWhitespace.destroy();
    withWhitespace.destroy();
  });

  it('reports every edit to onEdit with the whole text', () => {
    const onEdit = vi.fn();
    const view = mountEditor('', onEdit);
    view.dispatch({ changes: { from: 0, insert: 'x = 1' } });
    expect(onEdit).toHaveBeenLastCalledWith('x = 1');
    view.destroy();
  });

  it('marks an invalid script with a Check diagnostic in the live editor', async () => {
    const view = mountEditor('x = 1\n', () => undefined);
    forceLinting(view);
    await waitFor(() => {
      expect(diagnosticCount(view.state)).toBe(1);
    });
    view.destroy();
  });
});
