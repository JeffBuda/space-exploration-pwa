import { describe, expect, it } from 'vitest';
import {
  ADV_EMPTY_LABEL,
  ADV_EXTREME_LABEL,
  ADV_FULL_LIST,
  ADV_LARGE_COUNT,
  ADV_LARGE_CREDITS,
  ADV_LARGE_PRICE,
  ADV_LONG_BODY_NAME,
  ADV_LONG_HINT,
  ADV_LONG_LABEL,
  ADV_LONG_PASSENGER_NAME,
  ADV_LONG_SYSTEM_NAME,
  ADV_LONG_TAB_LABELS,
  ADV_MULTILINE_ERROR,
  ADV_NEWLINE_MESSAGE,
} from './adversarialContent';

/**
 * BT-9 fixture guard: the adversarial fixtures must stay adversarial. If a
 * future edit shortens one to match normal copy, these thresholds fail
 * instead of silently weakening every layout test that uses it.
 */
describe('adversarial content fixtures (BT-9)', () => {
  it('long labels exceed normal sample copy by a wide margin', () => {
    expect(ADV_LONG_LABEL.length).toBeGreaterThanOrEqual(40);
    expect(ADV_LONG_SYSTEM_NAME.length).toBeGreaterThanOrEqual(28);
    expect(ADV_LONG_BODY_NAME.length).toBeGreaterThanOrEqual(40);
    expect(ADV_LONG_PASSENGER_NAME.length).toBeGreaterThanOrEqual(40);
    expect(ADV_EXTREME_LABEL.length).toBeGreaterThan(ADV_LONG_LABEL.length + 20);
  });

  it('numeric fixtures reach six-to-nine-digit boundaries', () => {
    expect(String(ADV_LARGE_CREDITS)).toHaveLength(9);
    expect(String(ADV_LARGE_COUNT)).toHaveLength(9);
    expect(String(ADV_LARGE_PRICE)).toHaveLength(6);
  });

  it('messages are multiline-length prose, not one short line', () => {
    expect(ADV_MULTILINE_ERROR.length).toBeGreaterThanOrEqual(140);
    expect(ADV_MULTILINE_ERROR).not.toContain('\n');
    expect(ADV_NEWLINE_MESSAGE).toContain('\n');
    expect(ADV_LONG_HINT.length).toBeGreaterThanOrEqual(80);
  });

  it('list fixtures cover empty and fully populated bounds', () => {
    expect(ADV_FULL_LIST.length).toBeGreaterThanOrEqual(12);
    for (const label of ADV_FULL_LIST) expect(label.length).toBeGreaterThanOrEqual(20);
    expect(ADV_EMPTY_LABEL.length).toBeGreaterThanOrEqual(30);
    expect(ADV_LONG_TAB_LABELS.length).toBeGreaterThanOrEqual(4);
    expect(Math.max(...ADV_LONG_TAB_LABELS.map((l) => l.length))).toBeGreaterThanOrEqual(28);
  });
});
