import { describe, expect, it } from 'vitest';
import { STARTER_SOURCE } from '../samples/starter';
import { ideReducer, initialIdeState } from './ideState';

describe('PyBot IDE state', () => {
  it('starts with the starter script at revision 0', () => {
    expect(initialIdeState).toEqual({ source: STARTER_SOURCE, revision: 0 });
  });

  it('edited replaces the source and keeps the revision, because CodeMirror already shows the text', () => {
    const next = ideReducer(initialIdeState, { type: 'edited', source: 'x = 1\n' });
    expect(next).toEqual({ source: 'x = 1\n', revision: 0 });
  });

  it('edited with the same text returns the same state object', () => {
    const next = ideReducer(initialIdeState, { type: 'edited', source: STARTER_SOURCE });
    expect(next).toBe(initialIdeState);
  });

  it('reset loads the starter and bumps the revision so the editor remounts with it', () => {
    const edited = ideReducer(initialIdeState, { type: 'edited', source: 'x = 1\n' });
    const next = ideReducer(edited, { type: 'reset' });
    expect(next).toEqual({ source: STARTER_SOURCE, revision: 1 });
  });
});
