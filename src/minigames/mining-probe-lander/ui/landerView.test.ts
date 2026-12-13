import { describe, expect, it } from 'vitest';
import type { LanderMode, LanderSimState } from '../types';
import type { MinigameResult } from '@/engine/minigames/minigame.types';
import {
  describeLostLanding,
  isCrash,
  landerModeText,
  landerSummaryLines,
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
    const telemetry = toTelemetry(STATE, 120, 7200);
    expect(telemetry).toMatchObject({ altitude: 120, vx: -2.5, vy: 4, fuel: 75.5 });
    expect(telemetry.secondsLeft).toBeCloseTo(119.833, 2);
  });

  it('classifies crashes', () => {
    expect(isCrash('FLYING')).toBe(false);
    expect(isCrash('LANDED')).toBe(false);
    expect(isCrash('CRASHED_UNEVEN')).toBe(true);
  });

  it('has copy for every mode', () => {
    const modes: readonly LanderMode[] = ['FLYING', 'LANDED', 'CRASHED_IMPACT', 'TIMED_OUT'];
    modes.forEach((mode) => {
      expect(landerModeText(mode).length).toBeGreaterThan(0);
    });
  });

  it('summarizes a landing by its touchdown speeds', () => {
    const won: MinigameResult = { ...lost('LANDED'), won: true };
    expect(landerSummaryLines(won, { vx: 2500, vy: 4000 })).toEqual([
      'Touchdown at 4.0 m/s down, 2.5 m/s drift.',
    ]);
    // A held state without readable speeds summarizes to no lines, however it is malformed.
    expect(landerSummaryLines(won, null)).toEqual([]);
    expect(landerSummaryLines(won, 'LANDED')).toEqual([]);
    expect(landerSummaryLines(won, 42)).toEqual([]);
    expect(landerSummaryLines(won, {})).toEqual([]);
    expect(landerSummaryLines(won, { vx: 2500 })).toEqual([]);
    expect(landerSummaryLines(won, { vy: 4000 })).toEqual([]);
    expect(landerSummaryLines(won, { vx: '2500', vy: 4000 })).toEqual([]);
    expect(landerSummaryLines(won, { vx: 2500, vy: '4000' })).toEqual([]);
  });

  it('summarizes a lost landing by its crash cause', () => {
    expect(landerSummaryLines(lost('CRASHED_DRIFT'), STATE)).toEqual([
      'Horizontal drift sheared the landing struts on contact.',
    ]);
    expect(landerSummaryLines(lost('SOMETHING_ELSE'), STATE)).toEqual([]);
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
