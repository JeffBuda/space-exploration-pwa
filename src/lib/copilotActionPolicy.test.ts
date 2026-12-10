import { describe, it, expect } from 'vitest';
import { buildCopilotState } from '@/test/copilotFixture';
import { getCopilotActionPolicy, type CopilotActionPolicy } from './copilotActionPolicy';
import { parseCopilotCommand } from './shipCopilotParser';

const LANDED = buildCopilotState({ gamePhase: 'LANDED_MINING', selectedBodyId: 'sol-earth' });

function policyOf(text: string, state = buildCopilotState()): CopilotActionPolicy | null {
  const proposal = parseCopilotCommand(text, state);
  return proposal ? getCopilotActionPolicy(proposal, state) : null;
}

describe('getCopilotActionPolicy', () => {
  it.each([
    ['status', buildCopilotState()],
    ['check my cargo', buildCopilotState()],
    ['where am I', buildCopilotState()],
    ['help', buildCopilotState()],
    ['tell me about tesla', buildCopilotState()],
  ])('"%s" is read-only and runs without confirmation', (text, state) => {
    expect(policyOf(text, state)).toBe('read-only');
  });

  it('a valid, fully resolved mining command runs without confirmation', () => {
    expect(policyOf('mine iron', LANDED)).toBe('execute-without-confirmation');
  });

  it('a clipboard or file effect still asks first, even when the command only reads', () => {
    expect(policyOf('export', buildCopilotState())).toBe('requires-confirmation');
  });

  it('other mutations keep their confirmation', () => {
    expect(policyOf('select kepler', buildCopilotState())).toBe('requires-confirmation');
  });

  it('a mining command the planner refuses is not executable', () => {
    expect(policyOf('mine iron', buildCopilotState())).toBe('not-executable');
  });

  it('a line with no resolved command needs clarification', () => {
    expect(policyOf('mine', LANDED)).toBe('clarification-required');
  });
});
