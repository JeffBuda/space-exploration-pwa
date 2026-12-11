import { describe, expect, it } from 'vitest';
import { contractTitle, getAvailableContractsForPort } from '@/engine/contractEngine';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { StarNode } from '@/engine/mapTypes';
import { getPortMarket } from '@/lib/market';
import { buildCopilotState } from '@/test/copilotFixture';
import { isReadOnlyCommand } from './copilotReadOnly';
import { planCopilotCommand } from './copilotPlanner';
import { EMPTY_COPILOT_SESSION, submitCopilotInput, type CopilotStep } from './copilotSession';
import { parseCopilotCommand } from './shipCopilotParser';

const FIXED_DRAW = (): number => 0.5;

function parse(input: string, state: GameState) {
  return parseCopilotCommand(input, state);
}

/** The reply text of one line, sent as a fresh session. */
function replyTo(input: string, state: GameState): string {
  const step: CopilotStep = submitCopilotInput(EMPTY_COPILOT_SESSION, input, state, 1, FIXED_DRAW);
  return step.session.messages
    .filter((message) => message.role === 'copilot')
    .map((message) => message.text)
    .join('\n');
}

const UNKNOWN = 'Unknown until you visit';

/** A fixture state with one node changed (for example to make a system unvisited). */
function withNode(state: GameState, id: string, patch: Partial<StarNode>): GameState {
  const node = state.universeNodes[id];
  return { ...state, universeNodes: { ...state.universeNodes, [id]: { ...node, ...patch } } };
}

/** A system with a spaceport at Tesla, so Sol's board can list a job to a visited port. */
function withTeslaPort(state: GameState = buildCopilotState()): GameState {
  return withNode(state, 'tesla', { hasSpaceport: true });
}

/** The telemetry rows the reply to one line shows. */
function cardRows(input: string, state: GameState) {
  const command = parse(input, state)?.command;
  if (!command) throw new Error(`no command for "${input}"`);
  return planCopilotCommand(command, state).reply.card?.rows;
}

describe('system overview', () => {
  it('shows the body count of a visited system', () => {
    const rows = cardRows("What's at Sol?", buildCopilotState());
    expect(rows).toContainEqual({ label: 'Bodies', value: '2' });
    expect(rows).toContainEqual({ label: 'Stars', value: '1' });
  });

  it('knows the bodies of a revealed system the ship has not visited, and marks what is unknown', () => {
    const state = withNode(buildCopilotState(), 'kepler-186', { isDiscovered: false });
    const rows = cardRows("What's in Kepler-186?", state);
    expect(rows).toContainEqual(expect.objectContaining({ label: 'Bodies' }));
    expect(rows).not.toContainEqual({ label: 'Bodies', value: UNKNOWN });
    expect(rows).toContainEqual({ label: 'Spectral hints', value: UNKNOWN });
    expect(rows).toContainEqual({ label: 'Minerals (scanned)', value: UNKNOWN });
  });

  it('lists minerals only from scanned bodies', () => {
    const scanned = buildCopilotState({ scannedBodyIds: ['sol-earth'] });
    expect(cardRows("What's at Sol?", scanned)).toContainEqual({
      label: 'Minerals (scanned)',
      value: 'C, Fe',
    });
    expect(cardRows("What's at Sol?", buildCopilotState())).toContainEqual({
      label: 'Minerals (scanned)',
      value: 'None scanned yet',
    });
  });

  it('shows the job count only where there is a space base', () => {
    expect(cardRows("What's at Sol?", buildCopilotState())).toContainEqual({
      label: 'Jobs posted',
      value: '0',
    });
    expect(cardRows("What's at Kepler-186?", buildCopilotState())).not.toContainEqual(
      expect.objectContaining({ label: 'Jobs posted' })
    );
  });

  it('answers the locator forms: a system by name, "here", and a body as system and body', () => {
    const state = buildCopilotState();
    for (const input of ["What's at Sol?", "What's in Sol?", 'Tell me about Sol', "What's here?"]) {
      expect(parse(input, state)?.command).toEqual({ kind: 'info', systemId: 'sol' });
    }
    expect(parse("What's at sol-luna?", state)?.command).toEqual({
      kind: 'inspect_body',
      bodyId: 'sol-luna',
    });
    expect(parse("What's at Sol: Luna?", state)?.command).toEqual({
      kind: 'inspect_body',
      bodyId: 'sol-luna',
    });
  });
});

describe('body inspection', () => {
  it('refuses a body id that is not on the charts', () => {
    const plan = planCopilotCommand(
      { kind: 'inspect_body', bodyId: 'ghost-moon' },
      buildCopilotState()
    );
    expect(plan.reply.text).toBe("I don't have that body on my charts.");
  });

  it('describes a moon with its parent and its spectral hints', () => {
    const plan = planCopilotCommand(
      { kind: 'inspect_body', bodyId: 'sol-luna' },
      buildCopilotState()
    );
    expect(plan.reply.card?.rows).toEqual([
      { label: 'System', value: 'Sol' },
      { label: 'Type', value: 'Moon of Earth' },
      { label: 'Safety', value: 'Safe' },
      { label: 'Spectral hints', value: 'Fe' },
      { label: 'Minerals', value: 'Not scanned yet' },
    ]);
  });

  it('reveals minerals only once the body is scanned', () => {
    const state = buildCopilotState({ scannedBodyIds: ['sol-luna'] });
    const plan = planCopilotCommand({ kind: 'inspect_body', bodyId: 'sol-luna' }, state);
    expect(plan.reply.card?.rows).toContainEqual({ label: 'Minerals', value: 'Fe, C' });
  });

  it('answers "Tell me about Luna" by name', () => {
    expect(parse('Tell me about Luna', buildCopilotState())?.command).toEqual({
      kind: 'inspect_body',
      bodyId: 'sol-luna',
    });
    expect(replyTo('Tell me about Luna', buildCopilotState())).toContain('Luna in Sol');
  });

  it('knows a body of a revealed system the ship has never entered, and marks its hidden details unknown', () => {
    const state = buildCopilotState({
      universeBodies: {
        sol: [],
        tesla: [
          {
            id: 'tesla-hidden',
            systemId: 'tesla',
            parentBodyId: null,
            kind: 'planet',
            name: 'Lunar Base',
            safety: 'Safe',
            resourceHints: ['Au'],
            minableElements: ['Au'],
            landingDuration: 20,
          },
        ],
      },
    });
    const unvisited = withNode(state, 'tesla', { isDiscovered: false });
    expect(parse('Tell me about Lunar Base', unvisited)?.command).toEqual({
      kind: 'inspect_body',
      bodyId: 'tesla-hidden',
    });
    const rows = planCopilotCommand({ kind: 'inspect_body', bodyId: 'tesla-hidden' }, unvisited)
      .reply.card?.rows;
    expect(rows).toContainEqual({ label: 'Spectral hints', value: UNKNOWN });
    expect(rows).toContainEqual({ label: 'Minerals', value: UNKNOWN });
    expect(rows?.map((row) => row.value)).not.toContain('Au');
  });
});

describe('space base, jobs and market', () => {
  it('answers whether a space base is here, with its market and jobs', () => {
    const reply = replyTo('Is there a space base here?', buildCopilotState());
    expect(reply).toContain('Sol has a space base');
    const rows = cardRows('Is there a space base here?', buildCopilotState());
    expect(rows).toContainEqual({ label: 'Market', value: '118 elements quoted' });
  });

  it('answers "Is there a spaceport at Sol?" as a base question, not a docking command', () => {
    expect(parse('Is there a spaceport at Sol?', buildCopilotState())?.command).toEqual({
      kind: 'inspect',
      systemId: 'sol',
      aspect: 'base',
    });
  });

  it('says so when a system has no space base', () => {
    expect(replyTo('Is there a space base at Kepler-186?', buildCopilotState())).toBe(
      'No space base at Kepler-186.'
    );
  });

  it('lists the jobs from the authoritative board, and reports the rest past five', () => {
    const state = withTeslaPort(buildCopilotState());
    const board = getAvailableContractsForPort(state, 'sol');
    expect(board.length).toBeGreaterThan(5);
    const plan = planCopilotCommand(
      { kind: 'inspect', systemId: 'sol', aspect: 'contracts' },
      state
    );
    expect(plan.reply.card?.rows.map((row) => row.label)).toEqual([
      ...board.slice(0, 5).map(contractTitle),
      'More',
    ]);
    expect(plan.reply.card?.rows.at(-1)?.value).toBe(`${board.length - 5} more on the job board`);
  });

  it('hides a job whose destination the player has not revealed', () => {
    const state = withTeslaPort(buildCopilotState());
    const hiddenState = {
      ...state,
      revealedNodeIds: state.revealedNodeIds.filter((id) => id !== 'tesla'),
    };
    expect(getAvailableContractsForPort(hiddenState, 'sol')).toEqual([]);
    expect(replyTo('What contracts are available here?', hiddenState)).toBe(
      'No jobs you can see are posted at Sol right now.'
    );
  });

  it('says there are no jobs where there is no base', () => {
    expect(replyTo('What contracts are available at Kepler-186?', buildCopilotState())).toBe(
      'No space base at Kepler-186, so no jobs are posted there.'
    );
  });

  it('counts the elements for sale from the port market, not from the system resources', () => {
    const state = buildCopilotState({ discoveredElementIds: [1, 6] });
    const quotes = Object.values(getPortMarket('sol').prices);
    const fresh = quotes.filter((quote) => quote.atomicNumber !== 1 && quote.atomicNumber !== 6);
    expect(replyTo('What elements are for sale?', state)).toContain(
      `market quotes ${quotes.length} elements, ${fresh.length} new to your Codex`
    );
  });

  it('marks the market and jobs unknown for a port the ship has not visited', () => {
    const state = withNode(withTeslaPort(buildCopilotState()), 'tesla', { isDiscovered: false });
    expect(cardRows('Is there a space base at Tesla?', state)).toContainEqual({
      label: 'Market',
      value: UNKNOWN,
    });
    expect(replyTo('What contracts are available at Tesla?', state)).toBe(
      'The jobs at Tesla are unknown until you visit Tesla.'
    );
  });

  it('says nothing is for sale where there is no market', () => {
    expect(replyTo('What elements are for sale at Kepler-186?', buildCopilotState())).toBe(
      'No space base at Kepler-186, so nothing is for sale there.'
    );
  });

  it('does not quote a market the ship has not visited', () => {
    const state = withNode(buildCopilotState(), 'sol', { isDiscovered: false });
    expect(replyTo('What elements are for sale here?', state)).toBe(
      'The market at Sol is unknown until you visit Sol.'
    );
  });
});

describe('planets', () => {
  it('lists planets and moons apart, with the body count', () => {
    const state = buildCopilotState();
    expect(replyTo('What planets are here?', state)).toBe(
      'Sol has 2 bodies. Ask about one by name for details.'
    );
    expect(cardRows('What planets are here?', state)).toEqual([
      { label: 'Planets', value: 'Earth' },
      { label: 'Moons', value: 'Luna' },
    ]);
  });

  it('lists the bodies of a revealed system the ship has not visited', () => {
    const state = withNode(buildCopilotState(), 'kepler-186', { isDiscovered: false });
    expect(replyTo('What planets are in Kepler-186?', state)).toContain(
      'Ask about one by name for details.'
    );
  });
});

describe('questions that name nothing the player knows', () => {
  it('leaves "What is in my cargo hold?" to the cargo report', () => {
    expect(parse("What's in my cargo hold?", buildCopilotState())?.command).toEqual({
      kind: 'cargo',
    });
  });

  it('never names an unrevealed system in its reply', () => {
    const state = buildCopilotState();
    expect(parse("What's at Ghost?", state)).toBeNull();
    const reply = replyTo('What planets are in Ghost?', state);
    expect(reply).toContain("can't answer that one yet");
    expect(reply).not.toContain('Ghost');
    expect(replyTo('Tell me about Ghost', state)).toContain('I know: Sol, Kepler-186, Tesla.');
  });

  it('asks which one when a body name matches two bodies', () => {
    const base = buildCopilotState();
    const state = {
      ...base,
      universeBodies: {
        ...base.universeBodies,
        tesla: [
          {
            id: 'tesla-earth',
            systemId: 'tesla',
            parentBodyId: null,
            kind: 'planet' as const,
            name: 'Earth',
            safety: 'Safe' as const,
            resourceHints: [],
            minableElements: [],
            landingDuration: 20,
          },
        ],
      },
    };
    const proposal = parse("What's at Earth?", state);
    expect(proposal?.command).toBeNull();
    expect(proposal?.rejection).toContain('Which one?');
    expect(proposal?.options).toHaveLength(2);
    expect(replyTo("What's at Earth?", state)).toContain('matches several bodies');
  });
});

describe('read-only', () => {
  it('needs no confirmation: no pending proposal, and an immediate answer', () => {
    const state = buildCopilotState();
    for (const input of [
      "What's at Sol?",
      'Is there a space base here?',
      'What planets are here?',
      'What contracts are available here?',
      'What elements are for sale?',
      'Tell me about Luna',
    ]) {
      const step = submitCopilotInput(EMPTY_COPILOT_SESSION, input, state, 1, FIXED_DRAW);
      expect(step.session.pending, input).toBeNull();
      expect(step.actions, input).toEqual([]);
    }
  });

  it('classifies every inspection command as read-only', () => {
    const state = buildCopilotState();
    for (const input of ["What's at Sol?", 'What planets are here?', 'Tell me about Luna']) {
      const command = parse(input, state)?.command;
      expect(command && isReadOnlyCommand(command), input).toBe(true);
    }
  });
});
