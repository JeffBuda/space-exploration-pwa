/**
 * Session run-c3hxkt regressions: active-transit referents, merged compound replies,
 * and a bare "how" after a recommendation.
 */
import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import { activeDestinationEntity, resolveConversationReferences } from './copilotReferences';
import { EMPTY_CONVERSATION_CONTEXT } from './copilotConversation';
import { EMPTY_COPILOT_SESSION, submitCopilotInput, type CopilotSession } from './copilotSession';
import type { CopilotAdvisor } from './copilotTypes';

const NOW = Date.UTC(2026, 0, 2, 3, 4, 5);

function transitState(): GameState {
  const base = buildCopilotState();
  return buildCopilotState({
    universeNodes: {
      ...base.universeNodes,
      fourier: { ...base.universeNodes.tesla, id: 'fourier', name: 'Fourier' },
    },
    revealedNodeIds: [...base.revealedNodeIds, 'fourier'],
    gamePhase: 'IN_TRANSIT',
    activeHop: {
      fromNodeId: 'sol',
      toNodeId: 'fourier',
      remainingSeconds: 42,
      totalSeconds: 90,
      energyCost: 3,
    },
    activeRoute: ['fourier'],
  });
}

function send(session: CopilotSession, text: string, state: GameState, advisor?: CopilotAdvisor) {
  return submitCopilotInput(session, text, state, NOW, () => 0, advisor);
}

function copilotTexts(session: CopilotSession): string[] {
  return session.messages.filter((m) => m.role === 'copilot').map((m) => m.text);
}

function lastCopilot(session: CopilotSession): string {
  return copilotTexts(session).at(-1) ?? '';
}

describe('active transit destination referents', () => {
  it('"how long until we get there?" names the destination and the time left', () => {
    const { session } = send(EMPTY_COPILOT_SESSION, 'how long until we get there?', transitState());
    const reply = lastCopilot(session);
    expect(reply).toContain('Fourier');
    expect(reply).toContain('42s');
    expect(reply).not.toContain('Which place do you mean');
    expect(reply).not.toContain("can't answer that one yet");
  });

  it('"I mean our destination" resolves to the active destination, not the generic fallback', () => {
    const state = transitState();
    const first = send(EMPTY_COPILOT_SESSION, 'how long until we get there?', state).session;
    const { session } = send(first, 'I mean our destination', state);
    const reply = lastCopilot(session);
    expect(reply).toContain('Fourier');
    expect(reply).toContain('42s');
    expect(reply).not.toContain('I can help find a destination');
    expect(reply).not.toContain('Which place do you mean');
  });

  it('"where we\'re going?" names the plotted destination', () => {
    const { session } = send(EMPTY_COPILOT_SESSION, "where we're going?", transitState());
    expect(lastCopilot(session)).toContain('Fourier');
  });

  it('resolves "there" to the active destination with no remembered place', () => {
    const state = transitState();
    expect(activeDestinationEntity(state)?.label).toBe('Fourier');
    const outcome = resolveConversationReferences(
      'How far is there?',
      EMPTY_CONVERSATION_CONTEXT,
      null,
      state
    );
    expect(outcome.kind).toBe('rewritten');
    if (outcome.kind === 'rewritten') expect(outcome.text).toContain('Fourier');
  });

  it('resolves "there" to the first plotted stop when not yet in transit', () => {
    const routed = buildCopilotState({ activeRoute: ['kepler-186'] });
    expect(activeDestinationEntity(routed)?.label).toBe('Kepler-186');
  });
});

describe('compound replies merge into one bubble', () => {
  it('"where am I and what should I do?" answers both in a single Co-Pilot message', () => {
    const { session } = send(
      EMPTY_COPILOT_SESSION,
      'where am I and what should I do?',
      buildCopilotState()
    );
    const replies = copilotTexts(session);
    expect(replies).toHaveLength(1);
    expect(replies[0]).toContain('Sol');
    expect(replies[0]).toMatch(/say|select|scan|warp/i);
  });
});

describe('bare "how" after a recommendation', () => {
  const orbitAdvisor: CopilotAdvisor = {
    getNextHint: (_state, level) => ({
      topic: 'scan-body:sol-earth',
      level,
      text: 'Fly to orbit Earth and scan it.',
      rationale: 'A scan shows what a world holds before landing.',
      suggestedUtterance: 'orbit Earth',
    }),
  };

  it('"how" explains the recommended "orbit Earth" then scanning it', () => {
    const state = buildCopilotState();
    const advised = send(
      EMPTY_COPILOT_SESSION,
      'what should I do next?',
      state,
      orbitAdvisor
    ).session;
    expect(lastCopilot(advised)).toContain('orbit Earth');
    const { session } = send(advised, 'how', state, orbitAdvisor);
    const reply = lastCopilot(session);
    expect(reply).toContain('say "orbit Earth"');
    expect(reply).toContain('"scan"');
    expect(reply).not.toContain("can't answer that one yet");
  });

  it('"how do I do that?" gets the same concrete steps', () => {
    const state = buildCopilotState();
    const advised = send(
      EMPTY_COPILOT_SESSION,
      'what should I do next?',
      state,
      orbitAdvisor
    ).session;
    const { session } = send(advised, 'How do I do that?', state, orbitAdvisor);
    expect(lastCopilot(session)).toContain('orbit Earth');
    expect(lastCopilot(session)).not.toContain("can't answer that one yet");
  });

  it('"how" with no prior recommendation falls back to the current screen guidance', () => {
    const { session } = send(EMPTY_COPILOT_SESSION, 'how', buildCopilotState());
    const reply = lastCopilot(session);
    expect(reply).not.toContain("can't answer that one yet");
    expect(reply).toMatch(/select|scan|warp/i);
  });
});
