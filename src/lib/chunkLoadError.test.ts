import { describe, expect, it } from 'vitest';
import { isChunkLoadFailure } from './chunkLoadError';

describe('isChunkLoadFailure', () => {
  it.each([
    'Importing a module script failed.',
    'Failed to fetch dynamically imported module: https://x.test/assets/Panel-1a2b.js',
    'error loading dynamically imported module',
    'Loading chunk 42 failed.',
    'Loading CSS chunk vendor failed.',
  ])('recognises %s', (message) => {
    expect(isChunkLoadFailure(message)).toBe(true);
  });

  it.each(['x is undefined', 'Cannot read properties of null', ''])('ignores %s', (message) => {
    expect(isChunkLoadFailure(message)).toBe(false);
  });
});
