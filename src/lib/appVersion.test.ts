import { describe, expect, it } from 'vitest';
import { APP_VERSION } from './appVersion';

describe('APP_VERSION', () => {
  it('is the version the Vite config defines for the build', () => {
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/);
    expect(APP_VERSION).toBe(import.meta.env.VITE_APP_VERSION);
  });
});
