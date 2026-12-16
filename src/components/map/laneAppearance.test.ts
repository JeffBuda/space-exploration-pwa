import { describe, expect, it } from 'vitest';
import { laneAppearance, type LaneAppearanceInput } from './laneAppearance';

const base: LaneAppearanceInput = {
  distanceLY: 4.24,
  tier: 'nav',
  isActive: false,
  isPirated: false,
  isContract: false,
};

describe('laneAppearance', () => {
  it('writes whole light-years in the sector overview and one decimal closer in', () => {
    expect(laneAppearance({ ...base, tier: 'sector' }).label).toBe('4 LY');
    for (const tier of ['nav', 'system', 'deep'] as const) {
      expect(laneAppearance({ ...base, tier }).label).toBe('4.2 LY');
    }
  });

  it('colours a plain lane muted, a planned lane primary, a pirated lane red', () => {
    expect(laneAppearance(base).stroke).toBe('hsl(var(--border))');
    expect(laneAppearance({ ...base, isActive: true }).stroke).toBe('hsl(var(--primary))');
    expect(laneAppearance({ ...base, isPirated: true }).stroke).toBe('hsl(var(--destructive))');
  });

  it('gives a contract lane the contract colour even when it is also planned or pirated', () => {
    for (const extra of [{}, { isActive: true }, { isPirated: true }]) {
      expect(laneAppearance({ ...base, ...extra, isContract: true }).stroke).toBe(
        'hsl(var(--accent))'
      );
    }
  });

  it('never puts contract or pirate state in the label text', () => {
    const label = laneAppearance({ ...base, isContract: true, isPirated: true }).label;
    expect(label).toBe('4.2 LY');
  });

  it('keeps labels on lanes that are planned, contract or pirated at any length', () => {
    expect(laneAppearance(base).isEssential).toBe(false);
    expect(laneAppearance({ ...base, isActive: true }).isEssential).toBe(true);
    expect(laneAppearance({ ...base, isContract: true }).isEssential).toBe(true);
    expect(laneAppearance({ ...base, isPirated: true }).isEssential).toBe(true);
  });
});
