import { describe, expect, it } from 'vitest';
import { isDeveloperBuild } from './developerMode';

describe('isDeveloperBuild', () => {
  it('is on for a dev server', () => {
    expect(isDeveloperBuild({ DEV: true })).toBe(true);
  });

  it('is off for a production bundle with no opt-in', () => {
    expect(isDeveloperBuild({ DEV: false })).toBe(false);
  });

  it('is on for a production bundle built with VITE_DEVELOPER_MODE=true', () => {
    expect(isDeveloperBuild({ DEV: false, VITE_DEVELOPER_MODE: 'true' })).toBe(true);
  });

  it.each(['false', '1', 'TRUE', ''])('ignores VITE_DEVELOPER_MODE=%j', (value) => {
    expect(isDeveloperBuild({ DEV: false, VITE_DEVELOPER_MODE: value })).toBe(false);
  });
});
