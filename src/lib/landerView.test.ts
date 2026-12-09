import { describe, expect, it } from 'vitest';
import type { LanderMode, LanderSimState } from '@/minigames/mining-probe-lander/types';
import type { MinigameResult } from '@/engine/minigames/minigame.types';
import {
  describeLostLanding,
  isCrash,
  isLanderContextFor,
  landerModeText,
  toMetersPerSecond,
  toTelemetry,
} from './landerView';

const STATE: LanderSimState = {
  mode: 'FLYING',
  step: 10,
  x: 0,
  y: 0,
  vx: -2500,
  vy: 4000,
  fuel: 75_500,
  left: 0,
  right: 0,
  up: 0,
};

const lost = (finalMode: string): MinigameResult => ({
  kind: 'MINING_PROBE_LANDER',
  context: 'b|Safe|planet',
  won: false,
  finalMode,
});

describe('lander display helpers', () => {
  it('converts sim units to the units the player reads', () => {
    expect(toMetersPerSecond(1500)).toBe(1.5);
    expect(toTelemetry(STATE, 120)).toEqual({ altitude: 120, vx: -2.5, vy: 4, fuel: 75.5 });
  });

  it('classifies crashes and matches a context to its body', () => {
    expect(isCrash('FLYING')).toBe(false);
    expect(isCrash('LANDED')).toBe(false);
    expect(isCrash('CRASHED_UNEVEN')).toBe(true);
    expect(isLanderContextFor('b|Safe|planet', 'b')).toBe(true);
    expect(isLanderContextFor('bb|Safe|planet', 'b')).toBe(false);
  });

  it('has copy for every mode', () => {
    const modes: readonly LanderMode[] = ['FLYING', 'LANDED', 'CRASHED_IMPACT', 'TIMED_OUT'];
    modes.forEach((mode) => {
      expect(landerModeText(mode).length).toBeGreaterThan(0);
    });
  });

  it('explains a lost landing by how it was lost', () => {
    expect(describeLostLanding(null, null)).toBeNull();
    expect(describeLostLanding({ ...lost('LANDED'), won: true }, null)).toBeNull();
    expect(
      describeLostLanding(lost('ASSIST'), { roll: 12, threshold: 50, succeeded: false })
    ).toContain('12');
    expect(describeLostLanding(lost('ABANDONED'), null)).toContain('called off');
    expect(describeLostLanding(lost('CRASHED_DRIFT'), null)).toContain('Horizontal drift');
    expect(describeLostLanding(lost('SOMETHING_ELSE'), null)).toContain('failed');
  });
});
