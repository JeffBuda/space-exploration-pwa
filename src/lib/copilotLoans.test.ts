/**
 * Ship Co-Pilot bank-loan commands: read-only reports answer at once, take
 * and payoff propose through the confirmation gate, and a confirmation
 * re-validates against the live state it is confirmed with.
 */
import { describe, expect, it } from 'vitest';
import { gameReducer } from '@/game/gameReducer';
import type { GameState } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import { EMPTY_COPILOT_SESSION, submitCopilotInput, type CopilotSession } from './copilotSession';
import { parseCopilotCommand } from './shipCopilotParser';

const NOW = Date.UTC(2026, 0, 2, 3, 4, 5);

function send(session: CopilotSession, text: string, state: GameState) {
  return submitCopilotInput(session, text, state, NOW, () => 0);
}

const lastText = (session: CopilotSession) => session.messages.at(-1)?.text ?? '';

const atBank = (overrides: Partial<GameState> = {}) =>
  buildCopilotState({ gamePhase: 'SPACEPORT_BANK', ...overrides });

function withLoan(overrides: Partial<GameState> = {}): GameState {
  const bank = atBank({ credits: 1000, ...overrides });
  return gameReducer(bank, { type: 'TAKE_LOAN', payload: { offerId: 'sol-loan-1' } });
}

describe('read-only loan queries', () => {
  it.each(['loans', 'debt', 'bank', 'loan status', 'interest', 'ls loans', 'list loans'])(
    'answers "%s" at once with offers at a port and no proposal',
    (phrase) => {
      const step = send(EMPTY_COPILOT_SESSION, phrase, atBank());
      expect(step.actions).toEqual([]);
      expect(step.session.pending).toBeNull();
      expect(lastText(step.session)).toContain('take loan');
    }
  );

  it('lists active loans with payoff figures', () => {
    const state = withLoan();
    const step = send(EMPTY_COPILOT_SESSION, 'loans', state);
    expect(step.session.pending).toBeNull();
    expect(lastText(step.session)).toContain('Active loans');
    expect(lastText(step.session)).toContain('pay off');
  });

  it('answers a debt question without proposing anything', () => {
    const step = send(EMPTY_COPILOT_SESSION, 'how much debt do I have?', withLoan());
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([]);
  });
});

describe('take loan', () => {
  it('proposes through confirmation, then dispatches TAKE_LOAN for offer #1', () => {
    const state = atBank();
    const proposed = send(EMPTY_COPILOT_SESSION, 'take loan 1', state);
    expect(proposed.actions).toEqual([]);
    expect(proposed.session.pending?.command).toEqual({ kind: 'loan_take', offerIndex: 1 });
    const confirmed = send(proposed.session, 'yes', state);
    expect(confirmed.actions).toEqual([{ type: 'TAKE_LOAN', payload: { offerId: 'sol-loan-1' } }]);
  });

  it('explains politely outside a spaceport instead of proposing', () => {
    const hub = buildCopilotState({ gamePhase: 'STAR_SYSTEM_HUB' });
    const step = send(EMPTY_COPILOT_SESSION, 'take loan 1', hub);
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([]);
    expect(lastText(step.session)).toContain('Spaceport bank');
  });

  it('re-validates on confirmation: a filled loan cap blocks the stale proposal', () => {
    const proposed = send(EMPTY_COPILOT_SESSION, 'take loan 1', atBank());
    expect(proposed.session.pending).not.toBeNull();
    let full = atBank({ credits: 100000 });
    for (let i = 0; i < 5; i += 1) {
      full = gameReducer(full, { type: 'TAKE_LOAN', payload: { offerId: 'sol-loan-1' } });
    }
    const confirmed = send(proposed.session, 'yes', full);
    expect(confirmed.actions).toEqual([]);
  });

  it('never runs on a negation', () => {
    const step = send(EMPTY_COPILOT_SESSION, "don't take loan 1", atBank());
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
  });
});

describe('payoff loan', () => {
  it('proposes payoff by 1-based index and dispatches PAYOFF_LOAN on confirm', () => {
    const state = withLoan();
    const loanId = state.activeLoans[0].id;
    const proposed = send(EMPTY_COPILOT_SESSION, 'payoff loan 1', state);
    expect(proposed.session.pending?.command).toEqual({ kind: 'loan_payoff', index: 1 });
    const confirmed = send(proposed.session, 'yes', state);
    expect(confirmed.actions).toEqual([{ type: 'PAYOFF_LOAN', payload: { loanId } }]);
  });

  it('accepts "repay loan all" and settles every active loan', () => {
    const state = withLoan();
    const proposed = send(EMPTY_COPILOT_SESSION, 'repay loan all', state);
    expect(proposed.session.pending?.command).toEqual({ kind: 'loan_payoff', index: 'all' });
    const confirmed = send(proposed.session, 'yes', state);
    expect(confirmed.actions).toHaveLength(1);
    expect(confirmed.actions[0].type).toBe('PAYOFF_LOAN');
  });

  it('works from anywhere, not only at a bank', () => {
    const state: GameState = { ...withLoan(), gamePhase: 'IN_TRANSIT' };
    const proposal = parseCopilotCommand('payoff loan 1', state);
    expect(proposal?.command).toEqual({ kind: 'loan_payoff', index: 1 });
    expect(proposal?.rejection).toBeNull();
  });

  it('blocks payoff the balance cannot cover, with figures', () => {
    const state = { ...withLoan(), credits: 1 };
    const proposal = parseCopilotCommand('payoff loan 1', state);
    expect(proposal?.rejection).toContain('Payoff needs');
  });
});
