import { describe, expect, it } from 'vitest';
import { buildCopilotState } from '@/test/copilotFixture';
import { joinList, proposalPrompt, proposalSummary, runReply, shipTime } from './copilotPlanText';

describe('joinList', () => {
  it.each([
    [[], ''],
    [['a'], 'a'],
    [['a', 'b'], 'a and b'],
    [['a', 'b', 'c'], 'a, b and c'],
  ])('%j reads %j', (items, text) => {
    expect(joinList(items)).toBe(text);
  });
});

describe('shipTime', () => {
  it.each([
    [0, '1 second'],
    [30, '30 seconds'],
    [89, '89 seconds'],
    [90, '2 minutes'],
    [420, '7 minutes'],
    [3540, '59 minutes'],
    [3600, '1 hour'],
    [4800, '1 hour 20 minutes'],
    [7260, '2 hours 1 minute'],
  ])('%d seconds is said as %s', (seconds, text) => {
    expect(shipTime(seconds)).toBe(text);
  });
});

describe('proposalPrompt', () => {
  it('lists the steps, names the ship time and ends on the question', () => {
    expect(proposalPrompt(['Mine Iron (Fe)', 'Scan Tesla'], 420)).toBe(
      'Here is a 2-step plan, about 7 minutes of ship time:\n1. Mine Iron (Fe).\n2. Scan Tesla.\nProceed?'
    );
  });

  it('calls a single step the next step, and omits a time of zero', () => {
    expect(proposalPrompt(['Scan Tesla'], 0)).toBe('Next step:\n1. Scan Tesla.\nProceed?');
  });
});

describe('proposalSummary', () => {
  it('is one lower-case line for "Still waiting on"', () => {
    expect(proposalSummary(['Mine Iron (Fe)', 'Scan Tesla'])).toBe(
      'plan: mine iron (fe), scan tesla'
    );
  });
});

describe('runReply', () => {
  const final = buildCopilotState({ discoveredElementIds: [26, 6] });

  it('reports each step, the Codex count and the ship time', () => {
    expect(runReply({ lines: ['Mined Iron (Fe)'], seconds: 30, stopped: null, final })).toBe(
      'Done.\n1. Mined Iron (Fe).\nCodex: 2 of 118 elements. About 30 seconds of ship time passed.'
    );
  });

  it('says why it stopped and how to get a fresh plan', () => {
    const text = runReply({ lines: ['Mined Iron (Fe)'], seconds: 0, stopped: 'No Energy.', final });
    expect(text).toContain('Stopped early.');
    expect(text).toContain('No Energy.');
    expect(text).toContain('Ask "what should I do next" for a fresh plan.');
    expect(text).not.toContain('ship time passed');
  });

  it('announces a completed Codex', () => {
    const won = {
      ...final,
      endGameOutcome: {
        outcome: 'CODEX_VICTORY' as const,
        reason: 'CODEX_VICTORY' as const,
        headline: 'Codex complete',
        narrative: 'Every element is known.',
      },
    };
    expect(runReply({ lines: [], seconds: 0, stopped: null, final: won })).toContain(
      'The Codex is complete.'
    );
  });
});
