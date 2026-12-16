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
import { getLoanPayoffCredits } from '@/engine/loans';
import { exitsFor } from './copilotExits';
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
    expect(proposed.session.pending?.command).toEqual({
      kind: 'loan_take',
      offerIndex: 1,
      offerId: 'sol-loan-1',
    });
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
    expect(proposed.session.pending?.command).toEqual({
      kind: 'loan_payoff',
      index: 1,
      loanId,
    });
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
    expect(proposal?.command).toMatchObject({ kind: 'loan_payoff', index: 1 });
    expect(proposal?.rejection).toBeNull();
  });

  it('blocks payoff the balance cannot cover, with figures', () => {
    const state = { ...withLoan(), credits: 1 };
    const proposal = parseCopilotCommand('payoff loan 1', state);
    expect(proposal?.rejection).toContain('Payoff needs');
  });
});

describe('numbers the player did not give', () => {
  const twoLoans = (credits = 100_000): GameState => {
    const first = gameReducer(atBank({ credits }), {
      type: 'TAKE_LOAN',
      payload: { offerId: 'sol-loan-1' },
    });
    return gameReducer(first, { type: 'TAKE_LOAN', payload: { offerId: 'sol-loan-2' } });
  };

  it.each(['take loan', 'take a loan', 'borrow a loan'])(
    'asks which offer for "%s" instead of picking one',
    (phrase) => {
      const step = send(EMPTY_COPILOT_SESSION, phrase, atBank());
      expect(step.session.pending).toBeNull();
      expect(step.actions).toEqual([]);
      expect(lastText(step.session)).toContain('Which loan?');
      expect(lastText(step.session)).toContain('#3');
    }
  );

  it.each(['payoff loan', 'repay loan', 'pay off my debt'])(
    'asks which loan for "%s" when several are active',
    (phrase) => {
      const step = send(EMPTY_COPILOT_SESSION, phrase, twoLoans());
      expect(step.session.pending).toBeNull();
      expect(step.actions).toEqual([]);
      expect(lastText(step.session)).toContain('Which loan?');
    }
  );

  it('pays off the only loan when none is named', () => {
    const state = withLoan();
    const step = send(EMPTY_COPILOT_SESSION, 'pay off my debt', state);
    expect(step.session.pending?.command).toMatchObject({
      kind: 'loan_payoff',
      index: 1,
      loanId: state.activeLoans[0].id,
    });
  });

  it.each(['take loan 0', 'take loan 9'])('never wraps "%s" around to another offer', (phrase) => {
    const step = send(EMPTY_COPILOT_SESSION, phrase, atBank());
    expect(step.session.pending).toBeNull();
    expect(lastText(step.session)).toContain('There is no loan offer');
  });

  it('never wraps "payoff loan 0" around to the last loan', () => {
    const step = send(EMPTY_COPILOT_SESSION, 'payoff loan 0', twoLoans());
    expect(step.session.pending).toBeNull();
    expect(lastText(step.session)).toContain('no loan #0');
  });

  it('reads an amount as an amount, not a list position', () => {
    const step = send(EMPTY_COPILOT_SESSION, 'take the 1000 credit loan', atBank());
    expect(step.session.pending).toBeNull();
    expect(lastText(step.session)).toContain('Which loan?');
  });
});

describe('payoff all', () => {
  const twoLoans = (): GameState => {
    const first = gameReducer(atBank({ credits: 100_000 }), {
      type: 'TAKE_LOAN',
      payload: { offerId: 'sol-loan-1' },
    });
    return gameReducer(first, { type: 'TAKE_LOAN', payload: { offerId: 'sol-loan-2' } });
  };

  it('refuses when cash covers each loan but not all of them together', () => {
    const state = twoLoans();
    const payoffs = state.activeLoans.map((loan) => getLoanPayoffCredits(loan));
    const short = { ...state, credits: Math.max(...payoffs) + 1 };
    const step = send(EMPTY_COPILOT_SESSION, 'payoff loan all', short);
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([]);
    expect(lastText(step.session)).toContain('Paying off all 2 loans takes');
  });

  it('settles every loan when cash covers them all, and says so truthfully', () => {
    const state = twoLoans();
    const proposed = send(EMPTY_COPILOT_SESSION, 'payoff loan all', state);
    const confirmed = send(proposed.session, 'yes', state);
    expect(confirmed.actions).toHaveLength(2);
    const settled = confirmed.actions.reduce(gameReducer, state);
    expect(settled.activeLoans).toHaveLength(0);
    expect(lastText(confirmed.session)).toContain('All loans paid off');
  });
});

describe('confirmation keeps the order it showed', () => {
  const threeLoans = (): GameState => {
    let state = atBank({ credits: 100_000 });
    for (const offerId of ['sol-loan-1', 'sol-loan-2', 'sol-loan-3']) {
      state = gameReducer(state, { type: 'TAKE_LOAN', payload: { offerId } });
    }
    return state;
  };

  it('pays off the loan that was shown even after the list shifted', () => {
    const state = threeLoans();
    const shown = state.activeLoans[1].id;
    const proposed = send(EMPTY_COPILOT_SESSION, 'payoff loan 2', state);
    const shifted = { ...state, activeLoans: state.activeLoans.slice(1) };
    const confirmed = send(proposed.session, 'yes', shifted);
    expect(confirmed.actions).toEqual([{ type: 'PAYOFF_LOAN', payload: { loanId: shown } }]);
  });

  it('refuses when the loan that was shown is already settled', () => {
    const state = threeLoans();
    const proposed = send(EMPTY_COPILOT_SESSION, 'payoff loan 2', state);
    const settled = { ...state, activeLoans: [state.activeLoans[0], state.activeLoans[2]] };
    const confirmed = send(proposed.session, 'yes', settled);
    expect(confirmed.actions).toEqual([]);
    expect(lastText(confirmed.session)).toContain('already settled');
  });

  it('refuses a take whose offer is not sold at the port the ship is at now', () => {
    const state = atBank();
    const proposed = send(EMPTY_COPILOT_SESSION, 'take loan 2', state);
    const sol = state.universeNodes.sol;
    const elsewhere: GameState = {
      ...state,
      currentLocationId: 'vega',
      universeNodes: {
        ...state.universeNodes,
        vega: { ...sol, id: 'vega', name: 'Vega', hasSpaceport: true },
      },
    };
    const confirmed = send(proposed.session, 'yes', elsewhere);
    expect(confirmed.actions).toEqual([]);
    expect(lastText(confirmed.session)).toContain('not available here any more');
  });
});

describe('payoff reserve warning', () => {
  it('shows cash left after payoff and flags a payoff that would leave too little', () => {
    const state = withLoan();
    const payoff = getLoanPayoffCredits(state.activeLoans[0]);
    const tight = { ...state, credits: payoff + 1 };
    const flagged = send(EMPTY_COPILOT_SESSION, 'payoff loan 1', tight);
    expect(flagged.session.pending?.summary).toContain('Cash after: 1 CR');
    expect(flagged.session.pending?.summary).toContain("not enough for the next hour's bills");
    const roomy = send(EMPTY_COPILOT_SESSION, 'payoff loan 1', { ...state, credits: payoff + 500 });
    expect(roomy.session.pending?.summary).toContain('Cash after: 500 CR.');
    expect(roomy.session.pending?.summary).not.toContain('not enough');
  });
});

describe('the confirmations setting', () => {
  it('still applies to loans: with confirmations off a numbered take runs at once', () => {
    const off: CopilotSession = { ...EMPTY_COPILOT_SESSION, confirmations: false };
    const step = send(off, 'take loan 1', atBank());
    expect(step.actions).toEqual([{ type: 'TAKE_LOAN', payload: { offerId: 'sol-loan-1' } }]);
  });

  it('never runs a take that named no offer, even with confirmations off', () => {
    const off: CopilotSession = { ...EMPTY_COPILOT_SESSION, confirmations: false };
    const step = send(off, 'take a loan', atBank());
    expect(step.actions).toEqual([]);
  });
});

describe('opening and leaving the bank', () => {
  const atPort = () => buildCopilotState({ gamePhase: 'SPACEPORT_WELCOME' });

  it.each(['open bank', 'open the bank', 'go to the bank', 'visit bank'])(
    '"%s" opens the bank from the concourse at once',
    (phrase) => {
      const step = send(EMPTY_COPILOT_SESSION, phrase, atPort());
      expect(step.actions).toEqual([{ type: 'ENTER_BANK' }]);
    }
  );

  it.each(['leave bank', 'exit bank', 'port'])('"%s" leaves the bank at once', (phrase) => {
    const step = send(EMPTY_COPILOT_SESSION, phrase, atBank());
    expect(step.actions).toEqual([{ type: 'LEAVE_BANK' }]);
  });

  it('keeps bare "bank" as the read-only loan report', () => {
    const step = send(EMPTY_COPILOT_SESSION, 'bank', atPort());
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
  });

  it('explains where the bank can be opened from instead of failing silently', () => {
    const hub = buildCopilotState({ gamePhase: 'STAR_SYSTEM_HUB' });
    const step = send(EMPTY_COPILOT_SESSION, 'open bank', hub);
    expect(step.actions).toEqual([]);
    expect(lastText(step.session)).toContain('Dock first');
  });

  it('only advertises exits that work', () => {
    const welcome = exitsFor(atPort()).map((exit) => exit.say);
    const bank = exitsFor(atBank()).map((exit) => exit.say);
    expect(welcome).toContain('open bank');
    expect(welcome).not.toContain('bank');
    expect(bank).toContain('port');
  });
});
