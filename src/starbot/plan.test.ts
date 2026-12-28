/**
 * Plans on real games: the solver's own bot plays three seeds, and at every few states the chat
 * is asked for a plan. What a plan promises must hold on every one of them: it is short, it names
 * only what the player knows, it never touches the state it was built from, and approving it runs
 * exactly what it said, with no early stop on the state it was made for.
 */
import { describe, expect, it } from 'vitest';
import { traitsOf } from '@/engine/phaseTraits';
import type { GameState } from '@/engine/gameStateMachine.types';
import { buildPlan, MAX_PLAN_BEATS, MAX_PLAN_SECONDS } from '@/lib/copilotPlanProposal';
import { applyActions } from '@/lib/copilotPlanSupport';
import { EMPTY_COPILOT_SESSION, submitCopilotInput } from '@/lib/copilotSession';
import { walk } from '@/test/autopilotWalk';
import { deepFreeze } from '@/test/deepFreeze';
import { pendingPlanSteps } from '@/test/copilotPlanHelpers';
import { COPILOT_ADVISOR, getNextHint } from './advisor';

const SEEDS = ['sol-prime-001', '53', '136'];

function sampled(seed: string): GameState[] {
  const states: GameState[] = [];
  walk(seed, (state) => states.push(state), 400);
  return states.filter((_, index) => index % 3 === 0);
}

const ALL = SEEDS.flatMap(sampled);
const PLANNED = ALL.flatMap((state) => {
  const plan = buildPlan(state, 0, COPILOT_ADVISOR);
  return plan === null ? [] : [{ state, plan }];
});

function ask(state: GameState, text: string, session = EMPTY_COPILOT_SESSION) {
  return submitCopilotInput(session, text, state, 0, () => 0, COPILOT_ADVISOR);
}

describe('plans on real games', () => {
  it('are offered in a good share of the states a run passes through', () => {
    expect(PLANNED.length).toBeGreaterThan(ALL.length / 3);
  });

  it('are short, and begin with the move the single advice names', () => {
    for (const { state, plan } of PLANNED) {
      expect(plan.labels.length).toBeGreaterThan(0);
      expect(plan.labels.length).toBeLessThanOrEqual(MAX_PLAN_BEATS);
      expect(plan.steps[0]).toBe(getNextHint(state, 'explicit')?.suggestedUtterance);
    }
  });

  it('spend more than the time budget only on a first step that is long by itself', () => {
    const several = PLANNED.filter(({ plan }) => plan.labels.length > 1);
    expect(several.length).toBeGreaterThan(0);
    for (const { plan } of several) expect(plan.seconds).toBeLessThanOrEqual(MAX_PLAN_SECONDS);
  });

  it('are deterministic and never touch the state they were built from', () => {
    for (const { state, plan } of PLANNED.slice(0, 40)) {
      const frozen = deepFreeze(structuredClone(state));
      expect(buildPlan(frozen, 0, COPILOT_ADVISOR)).toEqual(plan);
    }
  });

  it('name an element only on a world the player has already scanned', () => {
    for (const { state, plan } of PLANNED) {
      const known = new Set(
        Object.values(state.universeBodies)
          .flat()
          .filter((body) => state.scannedBodyIds.includes(body.id))
          .flatMap((body) => body.minableElements)
      );
      const named = plan.labels.flatMap((label) =>
        [...label.matchAll(/\(([A-Z][a-z]?)\)/g)].map((match) => match[1])
      );
      for (const symbol of named)
        expect(known.has(symbol), `${symbol} in ${plan.labels.join()}`).toBe(true);
    }
  });

  it('never name a system the player has not charted', () => {
    for (const { state, plan } of PLANNED) {
      const charted = new Set([...state.revealedNodeIds, ...state.visitedSystemIds]);
      const hidden = Object.values(state.universeNodes)
        .filter((node) => !charted.has(node.id) && node.id !== state.currentLocationId)
        .filter((node) => node.name.length > 3)
        .map((node) => node.name);
      for (const name of hidden) {
        const whole = new RegExp(String.raw`(?<![\w-])${name}(?![\w-])`);
        expect(whole.test(plan.labels.join(' ')), name).toBe(false);
      }
    }
  });

  it('are not offered while pirates are on the ship', () => {
    const ambushed = ALL.filter(
      (state) => state.gamePhase === 'MINIGAME' && traitsOf(state).inTransitFamily
    );
    expect(ambushed.length).toBeGreaterThan(0);
    for (const state of ambushed) {
      expect(buildPlan(state, 0, COPILOT_ADVISOR)).toBeNull();
    }
  });
});

describe('approving a plan on real games', () => {
  it('runs every step it listed, with no early stop, and never loses an element', () => {
    for (const { state, plan } of PLANNED.slice(0, 60)) {
      const proposed = ask(state, 'what should I do next');
      expect(pendingPlanSteps(proposed.session)).toEqual(plan.steps);
      const ran = ask(state, 'yes', proposed.session);
      const text = ran.session.messages.at(-1)?.text ?? '';
      expect(text, plan.labels.join()).toMatch(/^Done\./);
      expect(ran.actions.length).toBeGreaterThan(0);
      const after = applyActions(state, ran.actions);
      expect(after.discoveredElementIds.length).toBeGreaterThanOrEqual(
        state.discoveredElementIds.length
      );
      const lines = text.split('\n').filter((line) => /^\d+\. /.test(line));
      expect(lines).toHaveLength(plan.labels.length);
    }
  });

  it('a plan that names a mined element really finds it', () => {
    const mining = PLANNED.filter(({ plan }) =>
      plan.labels.some((label) => /^Mine .*\(/.test(label))
    );
    expect(mining.length).toBeGreaterThan(0);
    for (const { state, plan } of mining) {
      const proposed = ask(state, 'what should I do next');
      const ran = ask(state, 'yes', proposed.session);
      const after = applyActions(state, ran.actions);
      const gained = after.discoveredElementIds.length - state.discoveredElementIds.length;
      const promised = plan.labels.filter((label) => /^Mine .*\(/.test(label)).length;
      expect(gained, plan.labels.join()).toBeGreaterThanOrEqual(promised);
    }
  });
});
