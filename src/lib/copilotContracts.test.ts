/**
 * StarBot contracts: listing, searching, sorting and inspecting the Job Board,
 * accepting ("buy"/"take") and turning in ("sell"/"complete") contracts through
 * the confirmation flow, plus question / negation / conditional safety and
 * fog-of-war non-leakage. Board listings come from the engine's real catalog
 * for the fixture sector; active contracts are hand-built state.
 */
import { describe, it, expect } from 'vitest';
import { getAvailableContractsForPort } from '@/engine/contractEngine';
import type { ActiveContract, GameState } from '@/engine/gameStateMachine.types';
import { getElementBySymbol } from '@/lib/game';
import { lookup } from '@/lib/records';
import { buildCopilotState } from '@/test/copilotFixture';
import { displayedContractIds } from './copilotContractPlanner';
import { resolveContractSelector } from './copilotContractSelector';
import { planCopilotCommand } from './copilotPlanner';
import { parseCopilotCommand, type ParsedCopilotProposal } from './shipCopilotParser';
import { EMPTY_COPILOT_SESSION, submitCopilotInput, type CopilotSession } from './copilotSession';
import { applyActions } from './copilotPlanSupport';

const NOW = Date.UTC(2026, 0, 2, 3, 4, 5);

/** Sol port state: Kepler-186 and Tesla also have spaceports, so Sol has a board. */
function portState(overrides: Partial<GameState> = {}): GameState {
  const base = buildCopilotState();
  const kepler = lookup(base.universeNodes, 'kepler-186');
  const tesla = lookup(base.universeNodes, 'tesla');
  return buildCopilotState({
    universeNodes: {
      ...base.universeNodes,
      ...(kepler ? { 'kepler-186': { ...kepler, hasSpaceport: true } } : {}),
      ...(tesla ? { tesla: { ...tesla, hasSpaceport: true } } : {}),
    },
    credits: 100_000,
    ...overrides,
  });
}

function boardOf(state: GameState) {
  return getAvailableContractsForPort(state, 'sol');
}

function activeContract(overrides: Partial<ActiveContract> = {}): ActiveContract {
  return {
    id: 'test-contract-1',
    kind: 'passenger',
    passengerName: 'Dr. Aris Thorne',
    distanceTier: 'local',
    deadlineBucket: 'session',
    originSystemId: 'sol',
    destinationSystemId: 'kepler-186',
    hopCount: 1,
    timeLimitSeconds: 7200,
    bidCredits: 500,
    depositCredits: 100,
    acceptedAtElapsedSeconds: 0,
    remainingSeconds: 7200,
    ...overrides,
  };
}

function parse(input: string, state: GameState): ParsedCopilotProposal {
  const proposal = parseCopilotCommand(input, state);
  if (!proposal) throw new Error(`"${input}" was not recognized`);
  return proposal;
}

function shownIds(input: string, state: GameState): readonly string[] {
  const proposal = parse(input, state);
  if (!proposal.command) throw new Error(proposal.rejection ?? 'no command');
  if (
    proposal.command.kind !== 'contracts_available' &&
    proposal.command.kind !== 'contracts_active'
  ) {
    throw new Error(`"${input}" is not a list command`);
  }
  const ids = displayedContractIds(proposal.command, state);
  if (ids === null) throw new Error(`"${input}" is not a list command`);
  return ids;
}

function send(session: CopilotSession, text: string, state: GameState) {
  return submitCopilotInput(session, text, state, NOW, () => 0);
}

const lastText = (session: CopilotSession) => session.messages[session.messages.length - 1].text;

describe('listing contracts', () => {
  it('lists the board immediately with payout, deposit, route and deadline', () => {
    const state = portState({ gamePhase: 'SPACEPORT_JOB_BOARD' });
    const step = send(EMPTY_COPILOT_SESSION, 'list contracts', state);
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([]);
    const text = lastText(step.session);
    expect(text).toContain('Contracts for sale at Sol');
    expect(text).toContain('#1');
    expect(text).toMatch(/\+\d+ CR/);
    expect(text).toMatch(/-\d+ CR/);
    expect(boardOf(state).length).toBeGreaterThan(0);
  });

  it('lists active contracts with slot usage and delivery readiness', () => {
    const state = portState({
      gamePhase: 'STAR_SYSTEM_HUB',
      currentLocationId: 'kepler-186',
      activeContracts: [activeContract()],
    });
    const step = send(EMPTY_COPILOT_SESSION, 'show my contracts', state);
    expect(step.session.pending).toBeNull();
    expect(lastText(step.session)).toContain('1 / 4');
    expect(lastText(step.session)).toContain('Ready to turn in here');
    expect(lastText(step.session)).toContain('Dr. Aris Thorne');
  });

  it('inspects one contract by index, destination and passenger name', () => {
    const state = portState({ gamePhase: 'SPACEPORT_JOB_BOARD' });
    const board = boardOf(state);
    const first = board[0];
    for (const utterance of ['tell me about contract 1', 'inspect contract #1']) {
      const proposal = parse(utterance, state);
      expect(proposal.command, utterance).toMatchObject({
        kind: 'contract_info',
        contractId: first.id,
      });
      expect(proposal.rejection).toBeNull();
    }
    const uniqueDest = board.find(
      (c) => board.filter((o) => o.destinationSystemId === c.destinationSystemId).length === 1
    );
    if (uniqueDest) {
      const destName = lookup(state.universeNodes, uniqueDest.destinationSystemId)?.name ?? '';
      expect(parse(`details on the ${destName} contract`, state).command).toMatchObject({
        kind: 'contract_info',
        contractId: uniqueDest.id,
      });
    }
    const sameDest = board.filter((c) => c.destinationSystemId === first.destinationSystemId);
    const firstDestName = lookup(state.universeNodes, first.destinationSystemId)?.name ?? '';
    const byDest = parse(`details on the ${firstDestName} contract`, state);
    if (sameDest.length > 1) {
      expect(byDest.command).toBeNull();
      expect(byDest.contractClarification?.action).toBe('info');
      expect(byDest.rejection).toContain('matches several');
    } else {
      expect(byDest.command).toMatchObject({ kind: 'contract_info', contractId: first.id });
    }
    const active = portState({ activeContracts: [activeContract()] });
    expect(parse("inspect Dr. Aris Thorne's contract", active).command).toMatchObject({
      kind: 'contract_info',
      contractId: 'test-contract-1',
      source: 'active',
    });
  });
});

describe('searching and sorting the board', () => {
  it('filters by kind, destination, hops, element, payout, deposit and deadline', () => {
    const state = portState({ gamePhase: 'SPACEPORT_JOB_BOARD' });
    const board = boardOf(state);
    const byId = new Map(board.map((c) => [c.id, c]));
    const destName = lookup(state.universeNodes, board[0].destinationSystemId)?.name ?? '';

    expect(
      shownIds('list passenger contracts', state).every((id) => byId.get(id)?.kind === 'passenger')
    ).toBe(true);
    expect(
      shownIds('search cargo contracts', state).every(
        (id) => byId.get(id)?.kind === 'element_supply'
      )
    ).toBe(true);
    expect(
      shownIds(`find contracts to ${destName}`, state).every(
        (id) => byId.get(id)?.destinationSystemId === board[0].destinationSystemId
      )
    ).toBe(true);
    expect(
      shownIds('search contracts within 1 hop', state).every(
        (id) => (byId.get(id)?.hopCount ?? 9) <= 1
      )
    ).toBe(true);
    expect(
      shownIds('show epic contracts', state).every((id) => byId.get(id)?.distanceTier === 'epic')
    ).toBe(true);
    expect(
      shownIds('find no-deadline contracts', state).every(
        (id) => byId.get(id)?.timeLimitSeconds === null
      )
    ).toBe(true);
    expect(
      shownIds('contracts under 2 hours', state).every((id) => {
        const limit = byId.get(id)?.timeLimitSeconds;
        return limit !== null && limit !== undefined && limit <= 7200;
      })
    ).toBe(true);

    const supply = board.find((c) => c.kind === 'element_supply');
    if (supply) {
      const elementName = getElementBySymbol(supply.elementSymbol ?? '')?.name ?? '';
      const ids = shownIds(`search contracts for ${elementName}`, state);
      expect(ids).toContain(supply.id);
      expect(ids.every((id) => byId.get(id)?.elementSymbol === supply.elementSymbol)).toBe(true);
    }
    const threshold = Math.max(1, Math.min(...board.map((c) => c.bidCredits)) + 1);
    expect(
      shownIds(`find contracts paying over ${threshold} credits`, state).every(
        (id) => (byId.get(id)?.bidCredits ?? 0) >= threshold
      )
    ).toBe(true);
  });

  it('filters to contracts the player can afford', () => {
    const boardState = portState();
    const board = boardOf(boardState);
    const credits = board[Math.min(3, board.length - 1)].depositCredits;
    const state = portState({ credits });
    const ids = shownIds('show contracts I can afford', state);
    const byId = new Map(board.map((c) => [c.id, c]));
    expect(ids.length).toBeGreaterThan(0);
    expect(ids.every((id) => (byId.get(id)?.depositCredits ?? Infinity) <= credits)).toBe(true);
  });

  it('sorts by payout desc, deposit asc, hops asc and deadline asc (untimed last)', () => {
    const state = portState({ gamePhase: 'SPACEPORT_JOB_BOARD' });
    const board = boardOf(state);
    const byId = new Map(board.map((c) => [c.id, c]));
    const bids = shownIds('sort contracts by payout', state).map(
      (id) => byId.get(id)?.bidCredits ?? 0
    );
    expect(bids).toEqual([...bids].sort((a, b) => b - a));
    const deposits = shownIds('sort contracts by lowest deposit', state).map(
      (id) => byId.get(id)?.depositCredits ?? 0
    );
    expect(deposits).toEqual([...deposits].sort((a, b) => a - b));
    const hops = shownIds('order contracts by distance', state).map(
      (id) => byId.get(id)?.hopCount ?? 0
    );
    expect(hops).toEqual([...hops].sort((a, b) => a - b));
    const limits = shownIds('sort contracts by deadline', state).map(
      (id) => byId.get(id)?.timeLimitSeconds ?? Number.POSITIVE_INFINITY
    );
    expect(limits).toEqual([...limits].sort((a, b) => a - b));
  });

  it('never leaks an unrevealed destination when searching for it', () => {
    const state = portState({ gamePhase: 'SPACEPORT_JOB_BOARD' });
    const step = send(EMPTY_COPILOT_SESSION, 'find contracts to Ghost', state);
    expect(lastText(step.session)).not.toContain('Ghost');
    expect(lastText(step.session)).toContain('No contracts match that');
    const acceptStep = send(EMPTY_COPILOT_SESSION, 'accept the contract to Ghost', state);
    expect(acceptStep.session.pending).toBeNull();
    expect(lastText(acceptStep.session)).not.toContain('Ghost');
    expect(acceptStep.actions).toEqual([]);
  });
});

describe('accepting a contract', () => {
  it('proposes, then dispatches ACCEPT_CONTRACT on confirm (yes and button path)', () => {
    const state = portState({ gamePhase: 'SPACEPORT_JOB_BOARD' });
    const step = send(EMPTY_COPILOT_SESSION, 'accept contract 1', state);
    expect(step.session.pending).not.toBeNull();
    expect(step.actions).toEqual([]);
    expect(lastText(step.session)).toMatch(/deposit -\d+ CR/);
    const confirmed = send(step.session, 'yes', state);
    expect(confirmed.actions).toHaveLength(1);
    expect(confirmed.actions[0].type).toBe('ACCEPT_CONTRACT');
    const next = applyActions(state, confirmed.actions);
    expect(next.activeContracts).toHaveLength(1);
    expect(next.credits).toBeLessThan(state.credits);
  });

  it('enters the job board from the spaceport welcome screen on accept', () => {
    const state = portState({ gamePhase: 'SPACEPORT_WELCOME' });
    const step = send(EMPTY_COPILOT_SESSION, 'buy contract 1', state);
    const confirmed = send(step.session, 'confirm', state);
    expect(confirmed.actions.map((a) => a.type)).toEqual(['ENTER_JOB_BOARD', 'ACCEPT_CONTRACT']);
    expect(applyActions(state, confirmed.actions).activeContracts).toHaveLength(1);
  });

  it('resolves accept by destination and element', () => {
    const state = portState({ gamePhase: 'SPACEPORT_JOB_BOARD' });
    const board = boardOf(state);
    const uniqueDest = board.find(
      (c) => board.filter((o) => o.destinationSystemId === c.destinationSystemId).length === 1
    );
    if (uniqueDest) {
      const destName = lookup(state.universeNodes, uniqueDest.destinationSystemId)?.name ?? '';
      expect(parse(`accept the contract to ${destName}`, state).command).toMatchObject({
        kind: 'contract_accept',
        contractId: uniqueDest.id,
      });
    }
    const supply = board.find(
      (c) =>
        c.kind === 'element_supply' &&
        board.filter((o) => o.elementSymbol === c.elementSymbol).length === 1
    );
    if (supply) {
      const elementName = getElementBySymbol(supply.elementSymbol ?? '')?.name ?? '';
      expect(parse(`buy the ${elementName} contract`, state).command).toMatchObject({
        kind: 'contract_accept',
        contractId: supply.id,
      });
    }
  });

  it('cancels on no, dispatching nothing', () => {
    const state = portState({ gamePhase: 'SPACEPORT_JOB_BOARD' });
    const step = send(EMPTY_COPILOT_SESSION, 'take contract 1', state);
    const cancelled = send(step.session, 'no', state);
    expect(cancelled.actions).toEqual([]);
    expect(cancelled.session.pending).toBeNull();
  });

  it('asks which contract when the target is missing, then accepts the bare pick', () => {
    const state = portState({ gamePhase: 'SPACEPORT_JOB_BOARD' });
    const asked = send(EMPTY_COPILOT_SESSION, 'accept contract', state);
    expect(asked.session.pending).toBeNull();
    expect(lastText(asked.session)).toContain('Which contract?');
    const picked = send(asked.session, '1', state);
    expect(picked.session.pending?.command).toMatchObject({ kind: 'contract_accept' });
    const confirmed = send(picked.session, 'yes', state);
    expect(confirmed.actions[0].type).toBe('ACCEPT_CONTRACT');
  });

  it('respects the last shown sort order for index picks', () => {
    const state = portState({ gamePhase: 'SPACEPORT_JOB_BOARD' });
    const listed = send(EMPTY_COPILOT_SESSION, 'sort contracts by payout', state);
    const sortedFirst = shownIds('sort contracts by payout', state)[0];
    const proposalStep = send(listed.session, 'accept contract 1', state);
    expect(proposalStep.session.pending?.command).toEqual({
      kind: 'contract_accept',
      contractId: sortedFirst,
    });
  });

  it('blocks off-port, when slots are full, and when the deposit is unaffordable', () => {
    const hub = portState({ gamePhase: 'STAR_SYSTEM_HUB' });
    const hubStep = send(EMPTY_COPILOT_SESSION, 'accept contract 1', hub);
    expect(hubStep.session.pending).toBeNull();
    expect(lastText(hubStep.session)).toContain('spaceport');

    const full = portState({
      gamePhase: 'SPACEPORT_JOB_BOARD',
      activeContracts: [0, 1, 2, 3].map((i) =>
        activeContract({ id: `held-${i}`, destinationSystemId: 'tesla' })
      ),
    });
    const fullStep = send(EMPTY_COPILOT_SESSION, 'accept contract 1', full);
    expect(fullStep.session.pending).toBeNull();
    expect(lastText(fullStep.session)).toContain('slots are in use');

    const poor = portState({ gamePhase: 'SPACEPORT_JOB_BOARD', credits: 0 });
    const poorStep = send(EMPTY_COPILOT_SESSION, 'accept contract 1', poor);
    expect(poorStep.session.pending).toBeNull();
    expect(lastText(poorStep.session)).toContain('deposit');
  });
});

describe('completing a contract', () => {
  it('turns in by index at once, and awards bid plus deposit', () => {
    const state = portState({
      gamePhase: 'STAR_SYSTEM_HUB',
      currentLocationId: 'kepler-186',
      activeContracts: [activeContract()],
      credits: 1000,
    });
    const step = send(EMPTY_COPILOT_SESSION, 'complete contract 1', state);
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([
      { type: 'COMPLETE_CONTRACT', payload: { contractId: 'test-contract-1' } },
    ]);
    const next = applyActions(state, step.actions);
    expect(next.activeContracts).toEqual([]);
    expect(next.credits).toBe(1600);
  });

  it('resolves bare "complete delivery" to the one ready contract', () => {
    const state = portState({
      gamePhase: 'SPACEPORT_WELCOME',
      currentLocationId: 'kepler-186',
      activeContracts: [activeContract()],
    });
    const step = send(EMPTY_COPILOT_SESSION, 'complete delivery', state);
    expect(step.session.pending).toBeNull();
    expect(step.actions).toMatchObject([{ type: 'COMPLETE_CONTRACT' }]);
  });

  it('deducts required element units from cargo on an element-supply turn-in', () => {
    const contract = activeContract({
      id: 'supply-1',
      kind: 'element_supply',
      passengerName: undefined,
      elementSymbol: 'Fe',
      elementQuantity: 3,
    });
    const state = portState({
      gamePhase: 'STAR_SYSTEM_HUB',
      currentLocationId: 'kepler-186',
      activeContracts: [contract],
      cargo: { Fe: 5 },
    });
    const step = send(EMPTY_COPILOT_SESSION, 'sell the Fe contract', state);
    expect(step.session.pending).toBeNull();
    expect(step.actions).toMatchObject([{ type: 'COMPLETE_CONTRACT' }]);
    expect(applyActions(state, step.actions).cargo).toEqual({ Fe: 2 });
  });

  it('asks to clarify between two ready contracts, then completes the bare pick', () => {
    const state = portState({
      gamePhase: 'STAR_SYSTEM_HUB',
      currentLocationId: 'kepler-186',
      activeContracts: [
        activeContract({ id: 'ready-1', passengerName: 'Ada Lovelace' }),
        activeContract({ id: 'ready-2', passengerName: 'Grace Hopper' }),
      ],
    });
    const asked = send(EMPTY_COPILOT_SESSION, 'complete delivery', state);
    expect(asked.session.pending).toBeNull();
    expect(lastText(asked.session)).toContain('matches several');
    const picked = send(asked.session, '2', state);
    expect(picked.session.pending).toBeNull();
    expect(picked.actions).toEqual([
      { type: 'COMPLETE_CONTRACT', payload: { contractId: 'ready-2' } },
    ]);
  });

  it('blocks at the wrong destination and when cargo units are missing', () => {
    const wrongDest = portState({
      gamePhase: 'STAR_SYSTEM_HUB',
      currentLocationId: 'tesla',
      activeContracts: [activeContract()],
    });
    const wrongStep = send(EMPTY_COPILOT_SESSION, 'turn in contract 1', wrongDest);
    expect(wrongStep.session.pending).toBeNull();
    expect(lastText(wrongStep.session)).toContain('Kepler-186');

    const contract = activeContract({
      kind: 'element_supply',
      passengerName: undefined,
      elementSymbol: 'Fe',
      elementQuantity: 4,
    });
    const missing = portState({
      gamePhase: 'STAR_SYSTEM_HUB',
      currentLocationId: 'kepler-186',
      activeContracts: [contract],
      cargo: { Fe: 1 },
    });
    const missingStep = send(EMPTY_COPILOT_SESSION, 'complete contract 1', missing);
    expect(missingStep.session.pending).toBeNull();
    expect(lastText(missingStep.session)).toContain('hold 1');
  });
});

describe('questions, negation and conditionals never mutate', () => {
  it('answers "can I accept…?" and "can I complete…?" without a proposal', () => {
    const board = portState({ gamePhase: 'SPACEPORT_JOB_BOARD' });
    const acceptStep = send(EMPTY_COPILOT_SESSION, 'can I accept contract 1?', board);
    expect(acceptStep.session.pending).toBeNull();
    expect(acceptStep.actions).toEqual([]);
    expect(lastText(acceptStep.session)).toContain('can accept');

    const poor = portState({ gamePhase: 'SPACEPORT_JOB_BOARD', credits: 0 });
    const poorStep = send(EMPTY_COPILOT_SESSION, 'can I accept contract 1?', poor);
    expect(lastText(poorStep.session)).toContain("can't accept");

    const ready = portState({
      gamePhase: 'STAR_SYSTEM_HUB',
      currentLocationId: 'kepler-186',
      activeContracts: [activeContract()],
    });
    const completeStep = send(EMPTY_COPILOT_SESSION, 'can I complete my contract here?', ready);
    expect(completeStep.session.pending).toBeNull();
    expect(lastText(completeStep.session)).toContain('ready to turn in');
  });

  it('explains how contracts work', () => {
    const step = send(EMPTY_COPILOT_SESSION, 'how do contracts work?', portState());
    expect(step.session.pending).toBeNull();
    expect(lastText(step.session)).toContain('deposit');
    expect(lastText(step.session)).toContain('4');
  });

  it.each([
    "don't accept contract 1",
    'cancel contract 1',
    'if I have enough credits, buy contract 2',
    'maybe take the Kepler-186 contract',
  ])('refuses "%s" with no proposal and no actions', (utterance) => {
    const state = portState({ gamePhase: 'SPACEPORT_JOB_BOARD' });
    const step = send(EMPTY_COPILOT_SESSION, utterance, state);
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([]);
  });

  it('builds no executable proposal for negated or conditional parses', () => {
    const state = portState({ gamePhase: 'SPACEPORT_JOB_BOARD' });
    for (const utterance of [
      "don't accept contract 1",
      'if I have enough credits, buy contract 2',
    ]) {
      const proposal = parse(utterance, state);
      expect(proposal.command?.kind).not.toBe('contract_accept');
      expect(proposal.rejection).not.toBeNull();
    }
  });

  it('routes a question through the planner preview without dispatching', () => {
    const state = portState({ gamePhase: 'SPACEPORT_JOB_BOARD' });
    const proposal = parse('can I accept contract 1?', state);
    expect(proposal.command).toMatchObject({ kind: 'contract_accept_check' });
    if (!proposal.command) throw new Error('no command');
    const plan = planCopilotCommand(proposal.command, state);
    expect(plan.actions).toEqual([]);
    expect(plan.blocked).toBeNull();
  });
});

describe('spoken contract index (US-CP-01)', () => {
  it('reads "contract two" as the second listing', () => {
    const state = portState();
    const board = boardOf(state);
    expect(board.length).toBeGreaterThanOrEqual(2);
    const result = resolveContractSelector(['contract', 'two'], board, board, state);
    expect(result).toMatchObject({ status: 'match', contract: board[1] });
  });
});
