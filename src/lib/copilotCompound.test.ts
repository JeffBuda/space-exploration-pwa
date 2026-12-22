import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import { marketAt } from '@/engine/portMarkets';
import { PROBE_SPECS } from '@/lib/probeView';
import { planCompoundRequest, type CompoundEntry, type CompoundPlan } from './copilotCompound';

/** The entry kinds in order, plus the command kind of each answer or proposal. */
function outline(plan: CompoundPlan | null) {
  return plan?.entries.map((entry) =>
    entry.kind === 'note' ? 'note' : [entry.kind, entry.command.kind]
  );
}

function notes(plan: CompoundPlan | null): string[] {
  return (plan?.entries ?? []).flatMap((entry) => (entry.kind === 'note' ? [entry.text] : []));
}

function proposalOf(plan: CompoundPlan | null): Extract<CompoundEntry, { kind: 'proposal' }> {
  const found = plan?.entries.find((entry) => entry.kind === 'proposal');
  if (found?.kind !== 'proposal') throw new Error('expected a proposal');
  return found;
}

const plan = (line: string, state: GameState = buildCopilotState()) =>
  planCompoundRequest(line, state);

/** A spaceport market state, where probes can be bought. */
const market = () => buildCopilotState({ gamePhase: 'SPACEPORT_MARKET', credits: 1000 });

describe('single commands stay on the single-command path', () => {
  it.each([
    'Show my energy',
    'Hi, show my energy',
    'Where is Tesla?',
    'If we scan, what happens?',
    'Buy five recon probes',
  ])('"%s" is not compound', (line) => {
    expect(plan(line, market())).toBeNull();
  });
});

describe('read-only requests answered together', () => {
  it('answers "tell me about" and "show my energy" in order', () => {
    expect(outline(plan('Tell me about Tesla and then show my energy.'))).toEqual([
      ['answer', 'info'],
      ['answer', 'energy'],
    ]);
  });

  it('answers two questions in one line', () => {
    expect(outline(plan('What is my energy and where am I?'))).toEqual([
      ['answer', 'energy'],
      ['answer', 'location'],
    ]);
  });

  it('gives no proposal for read-only requests', () => {
    const result = plan('What is my energy and where am I?');
    expect(result?.entries.some((entry) => entry.kind === 'proposal')).toBe(false);
  });

  it('refuses a question about a named place, and still answers the rest', () => {
    const result = plan('What is my energy and where is Tesla?');
    expect(outline(result)).toEqual([['answer', 'energy'], 'note']);
    expect(notes(result)[0]).toContain("can't be answered inside a longer line");
  });
});

describe('a conditional change', () => {
  it('proposes the change when the condition holds', () => {
    const state = buildCopilotState({ currentLocationId: 'tesla' });
    const result = plan('Check my energy, and if I have enough, scan.', state);
    expect(outline(result)).toEqual([
      ['answer', 'energy'],
      ['proposal', 'scan'],
    ]);
    expect(proposalOf(result).note).toBe('Your condition holds: you have enough Energy.');
  });

  it('gives the reason and no proposal when the gated change is blocked', () => {
    const result = plan('Check my energy, and if I have enough, warp.');
    expect(outline(result)).toEqual([['answer', 'energy'], 'note']);
    expect(notes(result)[0]).toContain("I can't propose this now");
  });

  it('asks for a clarification when the condition is not one it can check', () => {
    const result = plan('Scan if we have energy');
    expect(outline(result)).toEqual(['note']);
    expect(notes(result)[0]).toContain("I can't check “we have energy” yet");
  });

  it('refuses a condition on a route plot, which the planner cannot check against Energy', () => {
    const result = plan('Check my energy, and if I have enough, head to Tesla.');
    expect(notes(result)[0]).toContain('checked only before a warp or a scan');
    expect(result?.entries.some((entry) => entry.kind === 'proposal')).toBe(false);
  });

  it('refuses a condition on a read-only answer', () => {
    const result = plan('If I have enough energy, show my cargo.');
    expect(notes(result)[0]).toContain('A condition only gates a change');
  });
});

describe('spending limits', () => {
  it('proposes a purchase that fits the limit', () => {
    const cost = PROBE_SPECS.recon_mk1.costCredits * 5;
    const result = plan(
      `I want to buy five recon probes, but do not spend more than ${cost} credits.`,
      market()
    );
    const proposal = proposalOf(result);
    expect(proposal.command).toEqual({ kind: 'buy_probe', tierId: 'recon_mk1', quantity: 5 });
    expect(proposal.maxCredits).toBe(cost);
  });

  it('refuses a purchase that goes over the limit, and proposes nothing', () => {
    const cost = PROBE_SPECS.recon_mk1.costCredits * 5;
    const result = plan(
      `Buy five recon probes, but do not spend more than ${cost - 1} credits.`,
      market()
    );
    expect(outline(result)).toEqual(['note']);
    expect(notes(result)[0]).toContain(`over your limit of ${cost - 1} CR`);
  });

  it('gives no proposal for a limit that has no purchase to apply to', () => {
    const result = plan('Show my energy, but do not spend more than 50 credits.');
    expect(notes(result)).toEqual(['A spending limit applies to a purchase in the same request.']);
  });

  it('refuses two limits in one request', () => {
    const result = plan(
      'Buy one recon probe, but do not spend more than 500 credits, and keep it under 400 credits.',
      market()
    );
    expect(notes(result)).toEqual(['I can apply one spending limit at a time.']);
  });
});

describe('exclusions', () => {
  it('proposes the positive target when the excluded one is different', () => {
    const result = plan('Go to Kepler-186, not Tesla.');
    expect(proposalOf(result).command).toEqual({ kind: 'select', systemId: 'kepler-186' });
  });

  it('refuses when the excluded target is the one the change would use', () => {
    const result = plan('Go to Kepler-186, not Kepler-186.');
    expect(outline(result)).toEqual(['note']);
    expect(notes(result)[0]).toContain('leave out');
  });

  it('stops when the excluded name is not a known target', () => {
    const result = plan('Go to Kepler-186, not Venus.');
    expect(outline(result)).toEqual(['note', 'note']);
    expect(notes(result)[0]).toContain("couldn't tell what to leave out of “Venus”");
    expect(notes(result)[1]).toContain('I did not propose a change');
  });

  it('does not change an answer when the excluded name is a known system', () => {
    const result = plan('Tell me about Tesla, not Kepler-186.');
    expect(outline(result)).toEqual([['answer', 'info']]);
  });
});

describe('one change at a time', () => {
  it('asks which change first when two are requested together', () => {
    const result = plan('Go to Kepler-186 and then warp.');
    expect(result?.entries.some((entry) => entry.kind === 'proposal')).toBe(false);
    expect(notes(result)[0]).toContain('I can propose one change at a time');
  });

  it('proposes nothing when part of the request is not understood', () => {
    const result = plan('Go to Kepler-186 and then frobnicate.');
    expect(result?.entries.some((entry) => entry.kind === 'proposal')).toBe(false);
    expect(notes(result)).toContain("I didn't catch “frobnicate” as a command.");
  });
});

describe('negated and unsafe clauses', () => {
  it('refuses a negated change and still answers the other request', () => {
    const result = plan("Don't warp and show my energy.");
    expect(outline(result)).toEqual(['note', ['answer', 'energy']]);
    expect(notes(result)[0]).toContain("I won't do");
  });

  it('refuses an unsupported "unless" and asks for one thing at a time', () => {
    const result = plan('Unless we are landed, scan.');
    expect(notes(result)).toEqual(["I can't handle “unless” yet. Ask for one thing at a time."]);
  });

  it('explains a change that cannot run now, and proposes nothing', () => {
    const result = plan('Show my energy and takeoff');
    expect(outline(result)).toEqual([['answer', 'energy'], 'note']);
    expect(notes(result)[0]).toContain("I can't propose this now");
  });
});

describe('the other refusals and readings', () => {
  it('compares an element purchase with the real port price', () => {
    const ask = marketAt(buildCopilotState().portMarkets, 'sol').prices.Fe.ask;
    const total = Math.floor(ask * 2);
    const within = plan(`Buy 2 iron, but do not spend more than ${total} credits.`, market());
    expect(proposalOf(within).command).toEqual({ kind: 'buy', symbol: 'Fe', quantity: 2 });
    const over = plan(`Buy 2 iron, but do not spend more than ${total - 1} credits.`, market());
    expect(notes(over)[0]).toContain(`over your limit of ${total - 1} CR`);
  });

  it('applies a spending limit only to a purchase', () => {
    const result = plan(
      'Scan the system, but do not spend more than 5 credits.',
      buildCopilotState({ currentLocationId: 'tesla' })
    );
    expect(notes(result)).toContain(
      'A spending limit only applies to a purchase in the same request.'
    );
  });

  it('refuses a suggestion and answers the rest', () => {
    const result = plan('Maybe go to Kepler-186 and show my energy.');
    expect(outline(result)).toEqual(['note', ['answer', 'energy']]);
    expect(notes(result)[0]).toContain('sounds like a suggestion');
  });

  it('refuses a "when" clause, which it cannot check yet', () => {
    const result = plan('Go to Kepler-186 when I am ready and show my energy.');
    expect(notes(result)[0]).toContain("I can't act on");
  });

  it('gives the reason for an unknown target and answers the rest', () => {
    const result = plan('Tell me about Venus and show my energy.');
    expect(outline(result)).toEqual(['note', ['answer', 'energy']]);
    expect(notes(result)[0]).toContain("isn't on my known charts");
  });

  it('ignores a greeting clause', () => {
    const result = plan('Hi. Show my energy and cargo.');
    expect(outline(result)).toEqual([
      ['answer', 'energy'],
      ['answer', 'cargo'],
    ]);
  });
});

describe('a clause is never dropped from a longer line', () => {
  const landed = () =>
    buildCopilotState({ gamePhase: 'LANDED_MINING', selectedBodyId: 'sol-earth' });

  it('answers the read-only clause and proposes the purchase after "then"', () => {
    const result = plan('Check probes, then buy 2 recon mk2 probes.', market());
    expect(outline(result)).toEqual([
      ['answer', 'probes'],
      ['proposal', 'buy_probe'],
    ]);
  });

  it('explains the purchase when it cannot run here, rather than ignoring it', () => {
    const result = plan('Check probes, then buy 2 recon mk2 probes.', landed());
    expect(outline(result)).toEqual([['answer', 'probes'], 'note']);
    expect(notes(result)[0]).toContain('Probes are sold in the spaceport market');
  });

  it('refuses a mining order inside a longer line, and says to give it on its own', () => {
    const result = plan('Check status, then mine iron', landed());
    expect(outline(result)).toEqual([['answer', 'status'], 'note']);
    expect(notes(result)[0]).toBe('“mine iron” runs at once, so give it on its own.');
  });

  it('refuses a condition it cannot check, even when its clause is a mining order', () => {
    const result = plan('If iron is available, mine it', landed());
    expect(outline(result)).toEqual(['note']);
    expect(notes(result)[0]).toBe(
      "I can't check “iron is available” yet. I can only check “if I have enough” Energy."
    );
  });
});
