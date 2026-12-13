import { describe, expect, it } from 'vitest';
import { PASSWORD_HAXR_SIM as sim } from '../sim';
import type { HaxrConfig, HaxrSimState } from '../types';
import {
  announcement,
  clockBadge,
  crackedPercent,
  formatSecondsLeft,
  scrambleGlyph,
  slotHeading,
  slotViews,
  timeLeftPercent,
} from './haxrView';

const CONFIG: HaxrConfig = { code: [7, 0, 2, 10, 4, 17], timeLimitSeconds: 12 };

const advance = (state: HaxrSimState, letters: readonly (number | null)[]): HaxrSimState =>
  letters.reduce(
    (acc, letter) => sim.step(CONFIG, acc, letter === null ? null : { letter }),
    state
  );

const START = sim.init(CONFIG);
const TWO_LOCKED = advance(START, [7, 0]);
const WON = advance(START, CONFIG.code);
const EXPIRED = advance(
  START,
  Array.from({ length: 720 }, () => null)
);

describe('scrambleGlyph', () => {
  it('holds a glyph for 24 steps, then changes it', () => {
    expect(scrambleGlyph(0, 0)).toBe(scrambleGlyph(0, 23));
    expect(scrambleGlyph(0, 24)).not.toBe(scrambleGlyph(0, 0));
  });

  it('differs between slots in the same instant', () => {
    expect(scrambleGlyph(0, 0)).not.toBe(scrambleGlyph(1, 0));
  });

  it('changes at most 2.5 times a second', () => {
    const glyphs = Array.from({ length: 60 }, (_, step) => scrambleGlyph(2, step));
    const changes = glyphs.filter((glyph, step) => step > 0 && glyph !== glyphs[step - 1]);
    expect(changes.length).toBeLessThanOrEqual(3);
  });
});

describe('slotViews', () => {
  it('shows locked letters, one active slot and pending slots', () => {
    const slots = slotViews(CONFIG, TWO_LOCKED, false);
    expect(slots.map((slot) => slot.status)).toEqual([
      'locked',
      'locked',
      'active',
      'pending',
      'pending',
      'pending',
    ]);
    expect(slots.slice(0, 2).map((slot) => slot.glyph)).toEqual(['H', 'A']);
    expect(slots[0].label).toBe('Slot 1 of 6: H locked');
    expect(slots[2].label).toBe('Slot 3 of 6: active, not cracked yet');
  });

  it('keeps unsolved slots still under reduced motion', () => {
    const slots = slotViews(CONFIG, TWO_LOCKED, true);
    expect(slots.slice(2).map((slot) => slot.glyph)).toEqual(['?', '?', '?', '?']);
  });

  it('never lets an uncracked glyph depend on the code', () => {
    const other: HaxrConfig = { ...CONFIG, code: [25, 25, 25, 25, 25, 25] };
    const glyphs = (config: HaxrConfig) =>
      slotViews(config, START, false).map((slot) => slot.glyph);
    expect(glyphs(CONFIG)).toEqual(glyphs(other));
  });

  it('reveals the code once the cipher has expired', () => {
    const slots = slotViews(CONFIG, EXPIRED, false);
    expect(slots.every((slot) => slot.status === 'missed')).toBe(true);
    expect(slots.map((slot) => slot.glyph).join('')).toBe('HACKER');
    expect(slots[3].label).toBe('Slot 4 of 6: it was K');
  });

  it('shows every slot locked after a win', () => {
    expect(slotViews(CONFIG, WON, false).every((slot) => slot.status === 'locked')).toBe(true);
  });
});

describe('clock and meters', () => {
  it('counts the whole limit down to zero', () => {
    expect(timeLeftPercent(CONFIG, START)).toBe(100);
    expect(
      timeLeftPercent(
        CONFIG,
        advance(
          START,
          Array.from({ length: 360 }, () => null)
        )
      )
    ).toBe(50);
    expect(timeLeftPercent(CONFIG, EXPIRED)).toBe(0);
  });

  it('formats seconds left to a tenth', () => {
    expect(formatSecondsLeft(CONFIG, START)).toBe('12.0s');
    expect(
      formatSecondsLeft(
        CONFIG,
        advance(
          START,
          Array.from({ length: 6 }, () => null)
        )
      )
    ).toBe('11.9s');
    expect(formatSecondsLeft(CONFIG, EXPIRED)).toBe('0.0s');
  });

  it('turns the badge from caution to danger in the last quarter, and names the end', () => {
    const late = advance(
      START,
      Array.from({ length: 560 }, () => null)
    );
    expect(clockBadge(CONFIG, START)).toEqual({ tone: 'caution', text: 'TTL 12.0s' });
    expect(clockBadge(CONFIG, late).tone).toBe('danger');
    expect(clockBadge(CONFIG, WON)).toEqual({ tone: 'success', text: 'BREACHED' });
    expect(clockBadge(CONFIG, EXPIRED)).toEqual({ tone: 'danger', text: 'EXPIRED' });
  });

  it('reports the share of slots cracked', () => {
    expect([START, TWO_LOCKED, WON].map((s) => crackedPercent(CONFIG, s))).toEqual([0, 33, 100]);
  });

  it('heads the panel with the active slot, or says all are locked', () => {
    expect(slotHeading(CONFIG, START)).toBe('Active slot 1 of 6');
    expect(slotHeading(CONFIG, TWO_LOCKED)).toBe('Active slot 3 of 6');
    expect(slotHeading(CONFIG, WON)).toBe('All 6 slots locked');
    expect(slotHeading(CONFIG, EXPIRED)).toBe('Cipher expired');
  });
});

describe('announcement', () => {
  it('invites a first guess', () => {
    expect(announcement(CONFIG, START)).toBe('Tap or type a letter to try it in the active slot.');
  });

  it('names a hit and what is left', () => {
    expect(announcement(CONFIG, TWO_LOCKED)).toBe('Locked A in slot 2. 4 to go.');
  });

  it('names a miss against the active slot', () => {
    expect(announcement(CONFIG, advance(TWO_LOCKED, [25]))).toBe(
      'Z is not in slot 3. Try another letter.'
    );
  });

  it('says how the run ended', () => {
    expect(announcement(CONFIG, WON)).toBe('Access granted. The whole cipher is cracked.');
    expect(announcement(CONFIG, EXPIRED)).toBe('The cipher expired and the terminal locked.');
  });
});
