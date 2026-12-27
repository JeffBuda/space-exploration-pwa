import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine';
import { deepFreeze } from '@/test/deepFreeze';
import { bestLocalBody, bestSurveyTarget, knownMapOf, nearestUnscanned } from './advisor';
import { UNSCANNED_BODY_WEIGHT, bodyWorth, surveyWeight } from './scoring';
import { walk } from '@/test/autopilotWalk';

function hubStates(seed: string): GameState[] {
  const states: GameState[] = [];
  walk(seed, (state) => {
    if (state.gamePhase === 'STAR_SYSTEM_HUB') states.push(state);
  });
  return states;
}

describe('bestSurveyTarget', () => {
  const states = hubStates('sol-prime-001');

  it('has hub states to rank', () => {
    expect(states.length).toBeGreaterThan(5);
  });

  it('is deterministic and leaves the state untouched', () => {
    for (const state of states) {
      const frozen = deepFreeze(structuredClone(state));
      const map = knownMapOf(frozen);
      expect(bestSurveyTarget(frozen, map)).toBe(bestSurveyTarget(frozen, map));
    }
  });

  it('only names a scanned system on the known map, never the one the ship is in', () => {
    const named = states.flatMap((state) => {
      const target = bestSurveyTarget(state, knownMapOf(state));
      return target === null ? [] : [{ state, target }];
    });
    expect(named.length).toBeGreaterThan(0);
    for (const { state, target } of named) {
      expect(target).not.toBe(state.currentLocationId);
      expect(state.revealedNodeIds).toContain(target);
      expect(state.scannedSystemIds).toContain(target);
    }
  });

  it('weighs a system by what its bodies still offer, so an unscanned system offers nothing', () => {
    const weighed = states.flatMap((state) =>
      Object.values(knownMapOf(state).nodes).map((node) => ({
        scanned: state.scannedSystemIds.includes(node.id),
        weight: surveyWeight(state, node),
      }))
    );
    const unscanned = weighed.filter((w) => !w.scanned).map((w) => w.weight);
    expect(unscanned.every((weight) => weight === 0)).toBe(true);
    expect(weighed.every((w) => w.weight >= 0)).toBe(true);
  });
});

describe('nearestUnscanned', () => {
  it('names a revealed system that has not been scanned, not the one the ship is in', () => {
    const named = hubStates('53').flatMap((state) => {
      const id = nearestUnscanned(state, knownMapOf(state));
      return id === null ? [] : [{ state, id }];
    });
    expect(named.length).toBeGreaterThan(0);
    for (const { state, id } of named) {
      expect(state.scannedSystemIds).not.toContain(id);
      expect(id).not.toBe(state.currentLocationId);
    }
  });
});

describe('bestLocalBody', () => {
  it('prefers a body that is worth a visit and skips the excluded one', () => {
    const state = hubStates('53').find((s) => bestLocalBody(s) !== null);
    expect(state).toBeDefined();
    const best = bestLocalBody(state as GameState);
    expect(best).not.toBeNull();
    const body = best as NonNullable<typeof best>;
    expect(bodyWorth(state as GameState, body)).toBeGreaterThan(0);
    expect(bestLocalBody(state as GameState, body.id)?.id).not.toBe(body.id);
  });

  it('values an unscanned body at one common element', () => {
    const state = hubStates('53')[0];
    const body = (state.universeBodies[state.currentLocationId] ?? [])[0];
    const unscanned = {
      ...state,
      scannedBodyIds: state.scannedBodyIds.filter((id) => id !== body.id),
    };
    expect(bodyWorth(unscanned, body)).toBe(UNSCANNED_BODY_WEIGHT);
  });
});
