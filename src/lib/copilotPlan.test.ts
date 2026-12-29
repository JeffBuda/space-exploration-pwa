/**
 * The plan the chat offers for "what should I do next": one yes approves a short run of steps
 * that the solver's advice picked, and nothing moves before that yes. The real advisor and the real
 * reducer are used, on a small hand-built sector, so the words are checked against what happens.
 */
import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { COPILOT_ADVISOR } from '@/starbot';
import { buildCopilotState } from '@/test/copilotFixture';
import { pendingPlanSteps } from '@/test/copilotPlanHelpers';
import { applyActions } from './copilotPlanSupport';
import { confirmPending, EMPTY_COPILOT_SESSION, submitCopilotInput } from './copilotSession';
import type { CopilotSession } from './copilotTypes';

const NOW = Date.UTC(2026, 11, 27, 18, 0, 0);

function send(session: CopilotSession, text: string, state: GameState) {
  return submitCopilotInput(session, text, state, NOW, () => 0, COPILOT_ADVISOR);
}

const lastText = (session: CopilotSession): string => session.messages.at(-1)?.text ?? '';

/** The chat's own scenario: orbiting Earth, scanned, with Iron and Carbon still unknown. */
const orbitingScannedEarth = (): GameState =>
  buildCopilotState({
    gamePhase: 'ORBITING_BODY',
    selectedBodyId: 'sol-earth',
    scannedBodyIds: ['sol-earth'],
  });

describe('proposing a plan', () => {
  it('lists the steps, the ship time and the question, and moves nothing', () => {
    const state = orbitingScannedEarth();
    const step = send(EMPTY_COPILOT_SESSION, 'What is our next best course of action?', state);
    expect(lastText(step.session)).toBe(
      'Here is a 3-step plan, about 60 seconds of ship time:\n' +
        '1. Mine Iron (Fe).\n2. Mine Carbon (C).\n3. Scan Luna.\nProceed?'
    );
    expect(step.actions).toEqual([]);
    expect(step.effect).toBeNull();
    expect(step.session.pending?.summary).toBe('plan: mine iron (fe), mine carbon (c), scan luna');
  });

  it('answers every way of asking for the next move with the same plan', () => {
    const state = orbitingScannedEarth();
    const phrases = [
      'what should I do next',
      'what can we do next',
      'what do you suggest?',
      'any suggestions',
      'make me a plan',
      "what's the plan?",
    ];
    for (const phrase of phrases) {
      const steps = pendingPlanSteps(send(EMPTY_COPILOT_SESSION, phrase, state).session);
      expect(steps.length, phrase).toBeGreaterThan(0);
      expect(steps, phrase).toEqual(
        pendingPlanSteps(send(EMPTY_COPILOT_SESSION, 'what should I do next', state).session)
      );
    }
  });

  it('begins with the move the advice would have named alone', () => {
    const state = orbitingScannedEarth();
    const steps = pendingPlanSteps(
      send(EMPTY_COPILOT_SESSION, 'what should I do next', state).session
    );
    expect(steps[0]).toBe('land');
  });

  it('asks even with confirmations off, because the player must hear a plan first', () => {
    const quiet: CopilotSession = { ...EMPTY_COPILOT_SESSION, confirmations: false };
    const step = send(quiet, 'what should I do next', orbitingScannedEarth());
    expect(step.session.pending?.command.kind).toBe('plan_run');
    expect(step.actions).toEqual([]);
  });

  it('keeps a hint request a read-only hint', () => {
    const step = send(EMPTY_COPILOT_SESSION, "I'm stuck", orbitingScannedEarth());
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([]);
  });

  it('a second ask replaces the first plan', () => {
    const state = orbitingScannedEarth();
    const first = send(EMPTY_COPILOT_SESSION, 'what should I do next', state);
    const second = send(first.session, 'what do you suggest', state);
    expect(second.session.pending?.messageId).not.toBe(first.session.pending?.messageId);
    expect(second.session.messages.some((m) => m.confirmation === 'replaced')).toBe(true);
  });
});

describe('answering a plan', () => {
  const proposed = () =>
    send(EMPTY_COPILOT_SESSION, 'what should I do next', orbitingScannedEarth());

  it('"yes" runs every step at once and reports what was gained', () => {
    const state = orbitingScannedEarth();
    const step = send(proposed().session, 'yes', state);
    const after = applyActions(state, step.actions);
    expect(after.discoveredElementIds).toHaveLength(2);
    // Luna is a body of the ship's own system. A plan never scans a system the ship is not in.
    expect(after.scannedBodyIds).toContain('sol-luna');
    expect(after.scannedSystemIds).toEqual(state.scannedSystemIds);
    expect(lastText(step.session)).toBe(
      'Done.\n1. Mined Iron (Fe).\n2. Mined Carbon (C).\n3. Scanned Luna.\n' +
        'Codex: 2 of 118 elements. About 60 seconds of ship time passed.'
    );
    expect(step.session.pending).toBeNull();
  });

  it('the Confirm button does the same as saying yes', () => {
    const state = orbitingScannedEarth();
    const typed = send(proposed().session, 'yes', state);
    const pressed = confirmPending(proposed().session, state, NOW);
    expect(pressed.actions).toEqual(typed.actions);
    expect(pressed.actions.length).toBeGreaterThan(0);
  });

  it('"no" drops the plan and runs nothing', () => {
    const step = send(proposed().session, 'no', orbitingScannedEarth());
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
    expect(lastText(step.session)).toBe('Cancelled.');
  });

  it('refuses a plan whose first step went stale, instead of forcing it', () => {
    const away = buildCopilotState();
    const step = send(proposed().session, 'yes', away);
    expect(step.actions).toEqual([]);
    expect(lastText(step.session)).toContain("I can't do that now");
  });

  it('runs the steps that still work and says why it stopped at the one that does not', () => {
    const mining = buildCopilotState({
      gamePhase: 'LANDED_MINING',
      selectedBodyId: 'sol-earth',
      scannedBodyIds: ['sol-earth'],
      miningElement: 'Fe',
    });
    const plan = send(EMPTY_COPILOT_SESSION, 'what should I do next', mining);
    expect(pendingPlanSteps(plan.session)).toContain('scan');
    // Luna gets scanned while the plan waits: its scan step is now stale.
    const lunaScanned = { ...mining, scannedBodyIds: ['sol-earth', 'sol-luna'] };
    const step = send(plan.session, 'yes', lunaScanned);
    const text = lastText(step.session);
    expect(text).toContain('Stopped early.');
    expect(text).toContain('1. Mined Iron (Fe).');
    expect(text).toContain('Ask "what should I do next" for a fresh plan.');
    expect(applyActions(lunaScanned, step.actions).discoveredElementIds).toHaveLength(2);
  });
});

describe('when there is no plan to offer', () => {
  it('falls back to the one read-only hint', () => {
    const step = submitCopilotInput(
      EMPTY_COPILOT_SESSION,
      'what should I do next',
      orbitingScannedEarth(),
      NOW,
      () => 0
    );
    expect(step.session.pending).toBeNull();
    expect(lastText(step.session)).toContain("I can't see a clear next step");
  });
});
