/** Reserved commands (D-025, DLG-006). */

import { describe, expect, it } from 'vitest';
import { META_INTENTS } from './metaIntents';

describe('META_INTENTS', () => {
  it('holds exactly the six reserved commands of D-025', () => {
    expect(META_INTENTS.map(({ name }) => name)).toEqual([
      'stop',
      'repeat',
      'more',
      'options',
      'help',
      'status',
    ]);
  });

  it('makes every command a read with examples and speech', () => {
    for (const meta of META_INTENTS) {
      expect(meta.risk).toBe('read');
      expect(meta.examples.length).toBeGreaterThan(0);
      expect(meta.speechTemplate({}).text).toMatch(/\S/);
    }
  });
});
