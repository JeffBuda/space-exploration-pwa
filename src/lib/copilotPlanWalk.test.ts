import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import {
  groupBeats,
  MAX_WALK_STEPS,
  PIRATES_STOP,
  walkSteps,
  type Chooser,
} from './copilotPlanWalk';

const NOW = 0;
const never = (): boolean => false;
const script =
  (...phrases: string[]): Chooser =>
  (_state, index) =>
    phrases[index] ?? null;

const mining = (): GameState =>
  buildCopilotState({
    gamePhase: 'LANDED_MINING',
    selectedBodyId: 'sol-earth',
    scannedBodyIds: ['sol-earth'],
    miningElement: 'Fe',
  });

const ambush = (): GameState =>
  buildCopilotState({
    gamePhase: 'MINIGAME',
    activeHop: {
      fromNodeId: 'sol',
      toNodeId: 'kepler-186',
      remainingSeconds: 60,
      totalSeconds: 60,
      energyCost: 3,
    },
    minigames: {
      attempts: {},
      lastAssist: null,
      active: {
        kind: 'SIGNAL_JAMMER',
        key: 'copilot-test::SIGNAL_JAMMER::sol>kepler-186::1',
        attempt: 1,
        context: 'sol>kepler-186',
        subject: 'sol>kepler-186',
        traits: { cadence: 'IDLE', onBody: false, routeLocked: true, inTransitFamily: true },
      },
    },
  });

describe('walkSteps', () => {
  it('folds each phrase through the real reducer and counts the ship time it spends', () => {
    const walk = walkSteps(mining(), NOW, script('wait 30 seconds'), never);
    expect(walk.stopped).toBeNull();
    expect(walk.steps).toHaveLength(1);
    expect(walk.steps[0]).toMatchObject({ utterance: 'wait 30 seconds', seconds: 30 });
    expect(walk.steps[0].milestone).toMatchObject({ kind: 'element', symbols: ['Fe'] });
    expect(walk.final.discoveredElementIds).toEqual([26]);
  });

  it('leaves the state it was given untouched', () => {
    const start = mining();
    const before = structuredClone(start);
    walkSteps(start, NOW, script('wait 30 seconds'), never);
    expect(start).toEqual(before);
  });

  it('ends quietly when the chooser has nothing more to say', () => {
    const walk = walkSteps(buildCopilotState(), NOW, script(), never);
    expect(walk).toMatchObject({ steps: [], stopped: null });
  });

  it('stops on a step the planner refuses, keeping the steps before it', () => {
    const walk = walkSteps(mining(), NOW, script('wait 30 seconds', 'land'), never);
    expect(walk.steps).toHaveLength(1);
    expect(walk.stopped).toEqual(expect.any(String));
  });

  it('stops on a phrase that is not an order', () => {
    const walk = walkSteps(buildCopilotState(), NOW, script('what is here?'), never);
    expect(walk.steps).toEqual([]);
    expect(walk.stopped).toContain('not an order');
  });

  it('does not run spending orders for the player, even when they would run', () => {
    const market = buildCopilotState({ gamePhase: 'SPACEPORT_MARKET' });
    const walk = walkSteps(market, NOW, script('buy 1 Fe'), never);
    expect(walk.steps).toEqual([]);
    expect(walk.stopped).toContain('not something a plan runs');
  });

  it('never rolls through a pirate ambush', () => {
    const walk = walkSteps(ambush(), NOW, script('roll'), never);
    expect(walk).toMatchObject({ steps: [], stopped: PIRATES_STOP });
  });

  it('stops as soon as the plan is long enough', () => {
    const walk = walkSteps(
      mining(),
      NOW,
      script('wait 30 seconds', 'mine C', 'wait 30 seconds'),
      (steps) => steps.length >= 2
    );
    expect(walk.steps).toHaveLength(2);
  });

  it('gives up on a walk that never gains, after a fixed number of steps', () => {
    const idle = buildCopilotState({ currentEnergy: 0 });
    const walk = walkSteps(idle, NOW, () => 'wait 1 second', never);
    expect(walk.steps).toHaveLength(MAX_WALK_STEPS);
  });

  it('does not walk past the end of the game', () => {
    const over = buildCopilotState({ gamePhase: 'END_GAME' });
    expect(walkSteps(over, NOW, script('wait'), never).steps).toEqual([]);
  });
});

describe('groupBeats', () => {
  it('closes a beat at each step that gained something and keeps the rest as a last beat', () => {
    const walk = walkSteps(
      mining(),
      NOW,
      script('wait 30 seconds', 'mine C', 'wait 30 seconds', 'takeoff'),
      never
    );
    const beats = groupBeats(walk.steps);
    expect(beats.map((beat) => beat.steps.map((step) => step.utterance))).toEqual([
      ['wait 30 seconds'],
      ['mine C', 'wait 30 seconds'],
      ['takeoff'],
    ]);
    expect(beats.map((beat) => beat.milestone?.kind ?? null)).toEqual(['element', 'element', null]);
  });

  it('has no beats for no steps', () => {
    expect(groupBeats([])).toEqual([]);
  });
});
