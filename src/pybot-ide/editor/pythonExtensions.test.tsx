import { diagnosticCount, forceLinting } from '@codemirror/lint';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { fireEvent, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { pythonIdeExtensions } from './pythonExtensions';

function mountEditor(doc: string, onEdit: (source: string) => void): EditorView {
  const parent = document.createElement('div');
  document.body.append(parent);
  return new EditorView({
    parent,
    state: EditorState.create({ doc, extensions: pythonIdeExtensions(onEdit) }),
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
