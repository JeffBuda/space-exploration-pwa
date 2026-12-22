/**
 * Compound requests through the chat session: answers and notes are written in order, a
 * single change waits for the player's yes, and nothing runs without that confirmation.
 */
import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { PROBE_SPECS } from '@/lib/probeView';
import { buildCopilotState } from '@/test/copilotFixture';
import {
  EMPTY_COPILOT_SESSION,
  submitCopilotInput,
  type CopilotMessage,
  type CopilotSession,
} from './copilotSession';

const NOW = Date.UTC(2026, 0, 2, 3, 4, 5);

function send(session: CopilotSession, text: string, state: GameState) {
  return submitCopilotInput(session, text, state, NOW, () => 0);
}

function copilotTexts(session: CopilotSession): string[] {
  return session.messages
    .filter((message: CopilotMessage) => message.role === 'copilot')
    .map((message) => message.text);
}

const market = () => buildCopilotState({ gamePhase: 'SPACEPORT_MARKET', credits: 1000 });

describe('compound requests in the chat', () => {
  it('answers read-only requests together in one message, and proposes nothing', () => {
    const step = send(
      EMPTY_COPILOT_SESSION,
      'What is my energy and where am I?',
      buildCopilotState()
    );
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([]);
    expect(copilotTexts(step.session)).toHaveLength(1);
    expect(copilotTexts(step.session)[0]).toContain('Energy');
    expect(copilotTexts(step.session)[0]).toContain('Sol');
  });

  it('records the reading of the line in the transcript', () => {
    const step = send(
      EMPTY_COPILOT_SESSION,
      'Tell me about Tesla and then show my energy.',
      buildCopilotState()
    );
    const player = step.session.messages.find((message) => message.role === 'user');
    expect(player?.interpretation).toBe('compound: Tell me about Tesla · show my energy');
  });

  it('waits for a yes before it buys, then dispatches every probe', () => {
    const state = market();
    const cost = PROBE_SPECS.recon_mk1.costCredits * 2;
    const proposed = send(
      EMPTY_COPILOT_SESSION,
      `Buy two recon probes, but do not spend more than ${cost} credits.`,
      state
    );
    expect(proposed.actions).toEqual([]);
    expect(proposed.session.pending?.command).toEqual({
      kind: 'buy_probe',
      tierId: 'recon_mk1',
      quantity: 2,
    });
    expect(proposed.session.pending?.maxCredits).toBe(cost);

    const confirmed = send(proposed.session, 'Yes', state);
    expect(confirmed.actions.map((action) => action.type)).toEqual(['BUY_PROBE', 'BUY_PROBE']);
    expect(confirmed.session.pending).toBeNull();
  });

  it('refuses a purchase over the limit, and leaves no pending proposal', () => {
    const cost = PROBE_SPECS.recon_mk1.costCredits * 2;
    const step = send(
      EMPTY_COPILOT_SESSION,
      `Buy two recon probes, but do not spend more than ${cost - 1} credits.`,
      market()
    );
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([]);
    expect(copilotTexts(step.session).at(-1)).toContain('over your limit');
  });

  it('re-checks the spending limit at confirmation, against the live port', () => {
    const state = market();
    const cost = PROBE_SPECS.recon_mk1.costCredits * 2;
    const proposed = send(
      EMPTY_COPILOT_SESSION,
      `Buy two recon probes, but do not spend more than ${cost} credits.`,
      state
    );
    const pending = proposed.session.pending;
    if (!pending) throw new Error('expected a pending proposal');
    const tighter: CopilotSession = {
      ...proposed.session,
      pending: { ...pending, maxCredits: cost - 1 },
    };
    const confirmed = send(tighter, 'Yes', state);
    expect(confirmed.actions).toEqual([]);
    expect(copilotTexts(confirmed.session).at(-1)).toContain("I can't do that now");
  });

  it('runs a conditional change only after the player confirms it', () => {
    const state = buildCopilotState({ currentLocationId: 'tesla' });
    const proposed = send(
      EMPTY_COPILOT_SESSION,
      'Check my energy, and if I have enough, scan.',
      state
    );
    expect(proposed.session.pending?.command).toEqual({ kind: 'scan' });
    expect(proposed.actions).toEqual([]);
    const confirmed = send(proposed.session, 'Yes', state);
    expect(confirmed.actions.length).toBeGreaterThan(0);
  });

  it('cancels a compound proposal the same way as a single one', () => {
    const proposed = send(
      EMPTY_COPILOT_SESSION,
      'Buy one recon probe and then show my energy.',
      market()
    );
    expect(proposed.session.pending).not.toBeNull();
    const cancelled = send(proposed.session, 'No', market());
    expect(cancelled.session.pending).toBeNull();
    expect(cancelled.actions).toEqual([]);
  });

  it('keeps a single command on its own path, with its own proposal text', () => {
    const routed = buildCopilotState({ activeRoute: ['kepler-186'] });
    const step = send(EMPTY_COPILOT_SESSION, 'Clear my route.', routed);
    expect(step.session.pending?.command).toEqual({ kind: 'clear_route' });
    expect(copilotTexts(step.session).at(-1)).toContain('Proceed?');
  });

  it('runs a single harmless command at once, on its own path', () => {
    const step = send(EMPTY_COPILOT_SESSION, 'Take me to Kepler-186.', buildCopilotState());
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([{ type: 'PLOT_ROUTE_NODE', payload: { nodeId: 'kepler-186' } }]);
  });
});
