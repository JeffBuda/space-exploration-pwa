import { describe, expect, it } from 'vitest';
import type { LaneIntelView } from '@/lib/mapLens';
import { laneAppearance, type LaneAppearanceInput } from './laneAppearance';

const unknown: LaneIntelView = { kind: 'unknown', prior: '≈ 1 in 8' };
const clear: LaneIntelView = { kind: 'clear', prior: '≈ 1 in 8' };

const base: LaneAppearanceInput = {
  distanceLY: 3.5,
  isActive: false,
  isPirated: false,
  lens: 'route',
  intel: unknown,
};

describe('laneAppearance', () => {
  it('shows only the length outside the Risk lens, never the prior', () => {
    expect(laneAppearance(base).label).toBe('3.5 LY');
    expect(laneAppearance({ ...base, lens: undefined }).label).toBe('3.5 LY');
  });

  it('marks a known-pirated lane red with a skull in every lens', () => {
    for (const lens of ['route', 'risk', 'codex'] as const) {
      const look = laneAppearance({ ...base, isPirated: true, lens });
      expect(look.label).toBe('☠ 3.5 LY');
      expect(look.stroke).toBe('hsl(var(--destructive))');
    }
  });

  it('in the Risk lens shows known-clear lanes green and unknown lanes with their prior', () => {
    expect(laneAppearance({ ...base, lens: 'risk', intel: clear })).toMatchObject({
      label: '✓ 3.5 LY',
      stroke: 'hsl(var(--color-success))',
    });
    expect(laneAppearance({ ...base, lens: 'risk' })).toMatchObject({
      label: '≈ 1 in 8 ☠',
      stroke: 'hsl(var(--border))',
    });
    expect(laneAppearance({ ...base, lens: 'risk', intel: undefined }).label).toBe('3.5 LY');
  });

  it('uses the route colour for a planned lane', () => {
    expect(laneAppearance({ ...base, isActive: true }).stroke).toBe('hsl(var(--primary))');
  });

  it('fades lanes off the plan in the Codex and Ports lenses only', () => {
    expect(laneAppearance({ ...base, lens: 'codex' }).opacity).toBe(0.35);
    expect(laneAppearance({ ...base, lens: 'ports' }).opacity).toBe(0.35);
    expect(laneAppearance({ ...base, lens: 'ports', isActive: true }).opacity).toBe(1);
    expect(laneAppearance({ ...base, lens: 'risk' }).opacity).toBe(1);
  });
});
