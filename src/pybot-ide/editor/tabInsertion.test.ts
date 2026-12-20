import { EditorState, Text } from '@codemirror/state';
import { indentUnit } from '@codemirror/language';
import { describe, expect, it } from 'vitest';
import { pythonIdeExtensions, tabInsertion } from './pythonExtensions';

function stateWith(doc: string, anchor: number, head = anchor): EditorState {
  return EditorState.create({ doc, selection: { anchor, head } });
}

describe('Tab and indentation in the IDE editor', () => {
  it('Tab with a cursor inserts four spaces at the cursor', () => {
    const state = stateWith('ab', 1);
    const next = state.update(tabInsertion(state) ?? {}).state;
    expect(next.doc.toString()).toBe('a    b');
  });

  it('Tab over a selection is not a plain insert, so the editor indents the selected lines instead', () => {
    expect(tabInsertion(stateWith('abc', 0, 2))).toBeNull();
  });

  it('the indent unit is four spaces, so Enter keeps the indentation of the line above', () => {
    const state = EditorState.create({ extensions: pythonIdeExtensions(() => undefined) });
    expect(state.facet(indentUnit)).toBe('    ');
  });

  it('a cursor insert on an empty document leaves exactly four spaces', () => {
    const state = EditorState.create({ doc: Text.empty.toString() });
    const next = state.update(tabInsertion(state) ?? {}).state;
    expect(next.doc.toString()).toBe('    ');
  });
});
