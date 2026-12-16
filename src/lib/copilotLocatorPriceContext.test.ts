/**
 * US-CP-06: body-in-system locators ("Luna in Sol"), market price questions
 * ("what does iron cost?"), and contextual noun phrases ("that planet",
 * "the unscanned one", "the closest one") under fog of war.
 */
import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { marketAt } from '@/engine/portMarkets';
import { buildCopilotState } from '@/test/copilotFixture';
import { EMPTY_CONVERSATION_CONTEXT, type ConversationContext } from './copilotConversation';
import { extractCopilotEntities } from './copilotEntityExtractor';
import { resolveConversationReferences } from './copilotReferences';
import { EMPTY_COPILOT_SESSION, submitCopilotInput, type CopilotSession } from './copilotSession';
import { parseCopilotCommand } from './shipCopilotParser';

const NOW = Date.UTC(2026, 0, 2, 3, 4, 5);

function send(session: CopilotSession, text: string, state: GameState): string {
  const step = submitCopilotInput(session, text, state, NOW, () => 0);
  const replies = step.session.messages
    .filter((m) => m.role === 'copilot')
    .map((m) => m.text)
    .join('\n');
  return replies;
}

function lastReply(session: CopilotSession, text: string, state: GameState): string {
  const before = session.messages.length;
  const { session: next } = submitCopilotInput(session, text, state, NOW, () => 0);
  return next.messages
    .slice(before)
    .filter((m) => m.role === 'copilot')
    .map((m) => m.text)
    .join('\n');
}

function hawkingState(): GameState {
  const base = buildCopilotState();
  const planet = { ...base.universeBodies.sol[0], id: 'hawking:p1', name: 'Hawking c' };
  const moon = { ...planet, id: 'hawking:p1:m0', name: 'Hawking c-1', kind: 'moon' as const };
  return buildCopilotState({
    universeNodes: {
      ...base.universeNodes,
      hawking: { ...base.universeNodes.tesla, id: 'hawking', name: 'Hawking' },
    },
    revealedNodeIds: [...base.revealedNodeIds, 'hawking'],
    universeBodies: { ...base.universeBodies, hawking: [planet, moon] },
  });
}

/** Sol and Kepler-186 each have a moon named Luna: only a locator can tell them apart. */
function twoLunasState(): GameState {
  const base = buildCopilotState();
  const keplerLuna = {
    ...base.universeBodies.sol[1],
    id: 'kepler-186-luna',
    systemId: 'kepler-186',
    parentBodyId: null,
  };
  return buildCopilotState({
    universeBodies: { ...base.universeBodies, 'kepler-186': [keplerLuna] },
  });
}

function contextWith(state: GameState, patch: Partial<ConversationContext>): ConversationContext {
  return {
    ...EMPTY_CONVERSATION_CONTEXT,
    scope: { gamePhase: state.gamePhase, locationId: state.currentLocationId },
    ...patch,
  };
}

describe('body-in-system locators', () => {
  const state = buildCopilotState();

  it('resolves "orbit Luna in Sol" and "orbit Luna at Sol" to Luna', () => {
    expect(parseCopilotCommand('orbit Luna in Sol', state)?.command).toEqual({
      kind: 'orbit',
      bodyId: 'sol-luna',
    });
    expect(parseCopilotCommand('orbit Luna at Sol', state)?.command).toEqual({
      kind: 'orbit',
      bodyId: 'sol-luna',
    });
  });

  it('keeps the colon and hyphen locator forms working', () => {
    expect(parseCopilotCommand('orbit Sol: Luna', state)?.command).toEqual({
      kind: 'orbit',
      bodyId: 'sol-luna',
    });
    expect(parseCopilotCommand('orbit sol-luna', state)?.command).toEqual({
      kind: 'orbit',
      bodyId: 'sol-luna',
    });
  });

  it('resolves "tell me about Luna in Sol" to body info', () => {
    expect(parseCopilotCommand('tell me about Luna in Sol', state)?.command).toEqual({
      kind: 'body_info',
      bodyId: 'sol-luna',
    });
  });

  it('disambiguates same-named bodies by their named system', () => {
    const two = twoLunasState();
    expect(parseCopilotCommand('orbit Luna in Kepler-186', two)?.command).toEqual({
      kind: 'orbit',
      bodyId: 'kepler-186-luna',
    });
    expect(parseCopilotCommand('orbit Luna in Sol', two)?.command).toEqual({
      kind: 'orbit',
      bodyId: 'sol-luna',
    });
    const extracted = extractCopilotEntities('orbit Luna in Kepler-186', two);
    expect(extracted.entities).toContainEqual(
      expect.objectContaining({ type: 'body', value: 'kepler-186-luna' })
    );
  });

  it('resolves a dictated designator locator in its revealed system', () => {
    const hawking = hawkingState();
    expect(parseCopilotCommand('tell me about Hawking c-1 in Hawking', hawking)?.command).toEqual({
      kind: 'body_info',
      bodyId: 'hawking:p1:m0',
    });
    expect(parseCopilotCommand('orbit Hawking c-1 in Hawking', hawking)?.command).toEqual({
      kind: 'orbit',
      bodyId: 'hawking:p1:m0',
    });
  });

  it('refuses a body that is not in the named system instead of falling back', () => {
    const proposal = parseCopilotCommand('orbit Luna in Kepler-186', state);
    expect(proposal?.command).toBeNull();
    expect(proposal?.rejection).toContain('Kepler-186');
  });

  it('refuses an unrevealed system locator and leaks nothing from it', () => {
    const proposal = parseCopilotCommand('orbit Luna in Ghost', state);
    expect(proposal?.command).toBeNull();
    expect(proposal?.summary).toBe('');
  });

  it('answers "orbit Luna in Sol" end-to-end in chat', () => {
    const reply = send(EMPTY_COPILOT_SESSION, 'orbit Luna in Sol', state);
    expect(reply).toContain('Orbiting Luna');
  });
});

describe('element price questions', () => {
  const market = buildCopilotState({ gamePhase: 'SPACEPORT_MARKET' });
  const hub = buildCopilotState({ gamePhase: 'STAR_SYSTEM_HUB' });
  const iron = marketAt(buildCopilotState().portMarkets, 'sol').prices.Fe;

  it('quotes real Bid/Ask at the Spaceport Market and proposes nothing', () => {
    const step = submitCopilotInput(
      EMPTY_COPILOT_SESSION,
      'what does iron cost?',
      market,
      NOW,
      () => 0
    );
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([]);
    const reply = step.session.messages.map((m) => m.text).join('\n');
    expect(reply).toContain(`Bid ${iron.bid} CR`);
    expect(reply).toContain(`Ask ${iron.ask} CR`);
    expect(step.session.context.lastTurn).toEqual({
      kind: 'read',
      text: 'what does iron cost?',
    });
  });

  it('answers the other price phrasings at the market', () => {
    for (const line of [
      'price of iron',
      'how much is iron worth?',
      'what does iron cost at Sol?',
    ]) {
      expect(parseCopilotCommand(line, market)?.command, line).toEqual({
        kind: 'element_price',
        symbol: 'Fe',
        ...(line.includes('at Sol') ? { systemId: 'sol' } : {}),
      });
      expect(send(EMPTY_COPILOT_SESSION, line, market), line).toContain(`Ask ${iron.ask} CR`);
    }
  });

  it('outside the market, asks for docking and fabricates no numbers', () => {
    for (const line of ['what does iron cost?', 'price of iron', 'what does iron cost at Sol?']) {
      const reply = send(EMPTY_COPILOT_SESSION, line, hub);
      expect(reply, line).toContain('Spaceport Market');
      expect(reply, line).not.toContain(`${iron.bid} CR`);
      expect(reply, line).not.toContain(`${iron.ask} CR`);
    }
    const step = submitCopilotInput(EMPTY_COPILOT_SESSION, 'price of iron', hub, NOW, () => 0);
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([]);
  });

  it('refuses a price at an unrevealed system', () => {
    const proposal = parseCopilotCommand('what does iron cost at Ghost?', hub);
    expect(proposal?.command).toBeNull();
  });

  it('never runs on a negation', () => {
    const reply = send(EMPTY_COPILOT_SESSION, "don't tell me the price of iron", market);
    expect(reply).not.toContain(`Ask ${iron.ask} CR`);
    expect(reply.toLowerCase()).toContain("won't");
  });
});

describe('contextual noun phrases', () => {
  const state = buildCopilotState();

  it('resolves "that planet"/"that moon" to the single current-system body of that kind', () => {
    expect(
      resolveConversationReferences('orbit that planet', EMPTY_CONVERSATION_CONTEXT, null, state)
    ).toEqual({
      kind: 'rewritten',
      text: 'orbit Earth',
      echo: 'I took “that planet” to mean Earth.',
      keepsOptions: false,
    });
    expect(
      resolveConversationReferences('orbit that moon', EMPTY_CONVERSATION_CONTEXT, null, state)
    ).toMatchObject({ kind: 'rewritten', text: 'orbit Luna' });
  });

  it('asks which body when "that body" matches several here', () => {
    const outcome = resolveConversationReferences(
      'orbit that body',
      EMPTY_CONVERSATION_CONTEXT,
      null,
      state
    );
    expect(outcome.kind).toBe('clarify');
    if (outcome.kind === 'clarify') {
      expect(outcome.question).toContain('Earth');
      expect(outcome.question).toContain('Luna');
    }
  });

  it('resolves "that system" to the remembered system, else the current one', () => {
    const remembered = contextWith(state, {
      lastEntities: [{ id: 'tesla', type: 'system', label: 'Tesla' }],
    });
    expect(
      resolveConversationReferences('tell me about that system', remembered, null, state)
    ).toMatchObject({ kind: 'rewritten', text: 'tell me about Tesla' });
    expect(
      resolveConversationReferences(
        'tell me about that system',
        EMPTY_CONVERSATION_CONTEXT,
        null,
        state
      )
    ).toMatchObject({ kind: 'rewritten', text: 'tell me about Sol' });
  });

  it('resolves "scan the unscanned one" when one body here is unscanned', () => {
    const oneLeft = buildCopilotState({ scannedBodyIds: ['sol-earth'] });
    expect(
      resolveConversationReferences(
        'scan the unscanned one',
        EMPTY_CONVERSATION_CONTEXT,
        null,
        oneLeft
      )
    ).toMatchObject({ kind: 'rewritten', text: 'scan Luna' });
  });

  it('asks which one when several bodies here are unscanned', () => {
    const outcome = resolveConversationReferences(
      'scan the unscanned one',
      EMPTY_CONVERSATION_CONTEXT,
      null,
      state
    );
    expect(outcome.kind).toBe('clarify');
    if (outcome.kind === 'clarify') {
      expect(outcome.question).toContain('Earth');
      expect(outcome.question).toContain('Luna');
    }
    const reply = send(EMPTY_COPILOT_SESSION, 'scan the unscanned one', state);
    expect(reply).toContain('Earth');
    expect(reply).toContain('Luna');
  });

  it('ranks remembered systems for "the closest one", and asks with none remembered', () => {
    const remembered = contextWith(state, {
      lastEntities: [
        { id: 'tesla', type: 'system', label: 'Tesla' },
        { id: 'kepler-186', type: 'system', label: 'Kepler-186' },
      ],
    });
    expect(
      resolveConversationReferences('take me to the closest one', remembered, null, state)
    ).toMatchObject({ kind: 'rewritten', text: 'take me to Kepler-186' });
    expect(
      resolveConversationReferences(
        'take me to the closest one',
        EMPTY_CONVERSATION_CONTEXT,
        null,
        state
      )
    ).toMatchObject({ kind: 'clarify' });
  });

  it('never resolves to a body outside what the player may know', () => {
    const haunted = contextWith(state, {
      lastEntities: [{ id: 'ghost-planet', type: 'body', label: 'Ghost' }],
    });
    const outcome = resolveConversationReferences('orbit that planet', haunted, null, state);
    expect(outcome).toMatchObject({ kind: 'rewritten', text: 'orbit Earth' });
    if (outcome.kind === 'rewritten') expect(outcome.text).not.toContain('Ghost');
  });

  it('carries a follow-up through the chat session', () => {
    const after = submitCopilotInput(
      EMPTY_COPILOT_SESSION,
      'tell me about Earth',
      state,
      NOW,
      () => 0
    ).session;
    const reply = lastReply(after, 'orbit that planet', state);
    expect(reply).toContain('that planet');
    expect(reply).toContain('Orbiting Earth');
  });
});
