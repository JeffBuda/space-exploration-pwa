import { describe, expect, it } from 'vitest';
import { capitalEncounterConfigFor } from '../config';
import { HULL_TARGET } from '../constants';
import { CAPITAL_ENCOUNTER_SIM } from '../sim';
import type { CapitalEncounterSimState, Missile } from '../types';
import { HULL_BOX } from './hullBlueprints';
import {
  blipsOf,
  conditionOf,
  conditionsOf,
  flightProgress,
  LANE,
  laneSummary,
  mountsOf,
  placementOf,
  shieldGlow,
  sightline,
  toLane,
} from './laneView';

const config = capitalEncounterConfigFor('lane::1', { enemyClass: 1 });
const start = CAPITAL_ENCOUNTER_SIM.init(config);
const flying = (missiles: readonly Missile[]): CapitalEncounterSimState => ({ ...start, missiles });
const shot = (owner: 0 | 1, eta: number): Missile => ({ owner, target: HULL_TARGET, dmg: 1, eta });

describe('where the hulls sit', () => {
  it('puts you at the left facing right and the enemy at the right, flipped, both inside the lane', () => {
    const me = placementOf(0);
    const foe = placementOf(1);
    expect(me.flipped).toBe(false);
    expect(foe.flipped).toBe(true);
    expect(me.x).toBeGreaterThanOrEqual(0);
    expect(foe.x + HULL_BOX.width).toBeLessThanOrEqual(LANE.width);
    expect(me.x + HULL_BOX.width).toBeLessThan(foe.x);
  });

  it('turns a point of the enemy hull around so its nose faces you', () => {
    const nose: [number, number] = [70, 10];
    const stern: [number, number] = [8, 10];
    expect(toLane(0, nose)[0]).toBeGreaterThan(toLane(0, stern)[0]);
    expect(toLane(1, nose)[0]).toBeLessThan(toLane(1, stern)[0]);
    expect(toLane(0, nose)[0]).toBeLessThan(toLane(1, nose)[0]);
    expect(toLane(1, [HULL_BOX.width, 0])[0]).toBe(placementOf(1).x);
  });
});

describe('the sightline', () => {
  it('runs from your muzzle to the aimed hull and stops at the edge of a ring', () => {
    const hull = sightline({ x: 40, y: 28, r: 0 });
    const ringed = sightline({ x: 40, y: 28, r: 10 });
    expect(hull.from).toEqual(ringed.from);
    expect(hull.to[0]).toBeGreaterThan(hull.from[0]);
    expect(ringed.to[0]).toBeLessThan(hull.to[0]);
    expect(hull.to[0] - ringed.to[0]).toBeCloseTo(10, 5);
  });

  it('never runs backward when the ring is bigger than the gap', () => {
    const line = sightline({ x: 40, y: 28, r: 9999 });
    expect(line.to).toEqual(line.from);
  });
});

describe('missiles in flight', () => {
  it('places a salvo further along its track the fewer turns it has left', () => {
    expect(flightProgress(3, 3)).toBeLessThan(flightProgress(1, 3));
    expect(flightProgress(1, 2)).toBeLessThan(1);
    expect(flightProgress(0, 1)).toBe(1);
    expect(flightProgress(9, 1)).toBe(0);
  });

  it('draws one blip per side and arrival turn, with how many it holds', () => {
    const blips = blipsOf(flying([shot(0, 1), shot(0, 1), shot(1, 1), shot(1, 2)]), config);
    expect(blips).toHaveLength(3);
    expect(blips.find((blip) => blip.owner === 0)?.count).toBe(2);
    expect(blips.filter((blip) => blip.owner === 1).map((blip) => blip.eta)).toEqual([1, 2]);
  });

  it('keeps the two sides on separate tracks and moves yours right, theirs left', () => {
    const [mine, theirs] = blipsOf(flying([shot(0, 1), shot(1, 1)]), config);
    expect(mine.y).not.toBe(theirs.y);
    expect(blipsOf(flying([]), config)).toEqual([]);
    const [muzzleMe] = toLane(0, [HULL_BOX.width - 2, 28]);
    const [muzzleFoe] = toLane(1, [HULL_BOX.width - 2, 28]);
    expect(mine.x).toBeGreaterThan(muzzleMe);
    expect(mine.x).toBeLessThan(muzzleFoe);
  });
});

describe('shield shimmer', () => {
  it('shows nothing for a shield that is down or absent', () => {
    expect(shieldGlow(false, 4, 3)).toEqual({ arcs: 0, strength: 0 });
    expect(shieldGlow(true, 4, 0)).toEqual({ arcs: 0, strength: 0 });
  });

  it('always shows a faint arc for a ready shield and more, brighter ones with more EN', () => {
    const idle = shieldGlow(true, 0, 3);
    const full = shieldGlow(true, 6, 3);
    expect(idle.arcs).toBe(1);
    expect(idle.strength).toBeGreaterThan(0);
    expect(full.arcs).toBe(3);
    expect(full.strength).toBe(1);
    expect(shieldGlow(true, 99, 3).strength).toBe(1);
  });
});

describe('part condition', () => {
  it('is whole above half, hurt at half or less and down at nothing', () => {
    expect(conditionOf(100)).toBe('whole');
    expect(conditionOf(51)).toBe('whole');
    expect(conditionOf(50)).toBe('hurt');
    expect(conditionOf(1)).toBe('hurt');
    expect(conditionOf(0)).toBe('down');
  });

  it('reads each system of a ship, and counts its mounts', () => {
    const hurt = { ...start.ships[0], sys: [0, 100, 250, 250] };
    const read = conditionsOf(hurt, config.player, config);
    expect(read.shields).toBe('down');
    expect(read.beams).toBe('hurt');
    expect(read.launchers).toBe('whole');
    expect(mountsOf(config.enemy)).toEqual({
      beams: config.enemy.beamMounts,
      launchers: config.enemy.launchers,
      shields: config.enemy.shieldGens,
    });
  });
});

describe('the lane in words', () => {
  it('says what is aimed at and whose missiles land when', () => {
    expect(laneSummary(start, config, HULL_TARGET)).toBe('Your shot is aimed at the enemy hull.');
    const text = laneSummary(flying([shot(0, 1), shot(1, 2), shot(1, 2)]), config, 1);
    expect(text).toContain('aimed at the enemy beam.');
    expect(text).toContain('Your missiles: 1 landing in 1 turn.');
    expect(text).toContain('Enemy missiles: 2 landing in 2 turns.');
  });
});
