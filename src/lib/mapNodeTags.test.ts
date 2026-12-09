import { describe, expect, it } from 'vitest';
import { nodeTag } from './mapNodeTags';

const plain = { hasSpaceport: false, isFrontier: false };

describe('nodeTag', () => {
  it('lists up to two new symbols on a Codex target, ahead of any other tag', () => {
    expect(nodeTag({ hasSpaceport: true, isFrontier: true }, ['S', 'Ti', 'Fe'], false)).toEqual({
      text: '★ S · Ti',
      tone: 'codex',
    });
    expect(nodeTag(plain, ['Au'], false)?.text).toBe('★ Au');
  });

  it('says PORT for a port and unscanned for a frontier system', () => {
    expect(nodeTag({ hasSpaceport: true, isFrontier: false }, [], false)).toEqual({
      text: 'PORT',
      tone: 'port',
    });
    expect(nodeTag({ hasSpaceport: false, isFrontier: true }, [], false)).toEqual({
      text: 'unscanned',
      tone: 'unscanned',
    });
  });

  it('has no tag for a scanned system or for where the ship is parked', () => {
    expect(nodeTag(plain, [], false)).toBeNull();
    expect(nodeTag({ hasSpaceport: false, isFrontier: true }, [], true)).toBeNull();
  });
});
