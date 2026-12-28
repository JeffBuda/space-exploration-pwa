import { describe, expect, it } from 'vitest';
import { formatStamp } from './formatStamp';

describe('formatStamp', () => {
  it('writes the date and the time with seconds', () => {
    const text = formatStamp(Date.UTC(2026, 11, 28, 19, 42, 15), 'en-US', 'UTC');
    expect(text).toContain('Dec 28, 2026');
    expect(text).toContain('7:42:15');
    expect(text).toContain('PM');
  });

  it('follows the time zone it is given', () => {
    expect(formatStamp(Date.UTC(2026, 11, 28, 23, 30, 0), 'en-US', 'Asia/Tokyo')).toContain(
      'Dec 29, 2026'
    );
  });

  it('uses the device language and time zone when none is given', () => {
    expect(formatStamp(Date.UTC(2026, 11, 28, 12, 0, 0))).toMatch(/2026/);
  });
});
