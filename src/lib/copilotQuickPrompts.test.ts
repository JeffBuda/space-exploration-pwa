import { describe, expect, it } from 'vitest';
import { REFERENCE_STATES } from '@/test/starbot/referenceStates';
import type { ReferenceScenario } from '@/starbot/reference/referenceTypes';
import { planCopilotCommand } from './copilotPlanner';
import { EMPTY_COPILOT_SESSION, submitCopilotInput } from './copilotSession';
import { parseCopilotCommand } from './shipCopilotParser';

const SCENARIOS = Object.keys(REFERENCE_STATES) as readonly ReferenceScenario[];
const ASKS = ['help', 'exits', 'nav', 'next', 'lanes', 'route'] as const;

/** Why a chip would not run in `scenario`, or null when saying it really does something now. */
function problemWith(chip: string, scenario: ReferenceScenario): string | null {
  const state = REFERENCE_STATES[scenario]();
  const proposal = parseCopilotCommand(chip, state);
  if (proposal?.command === null || proposal === null) return 'not understood';
  if (proposal.rejection !== null) return proposal.rejection;
  return planCopilotCommand(proposal.command, state).blocked;
}

describe('quick-prompt buttons only offer lines that work in the state they describe', () => {
  it.each(SCENARIOS)('in the %s situation', (scenario) => {
    const state = REFERENCE_STATES[scenario]();
    const broken = ASKS.flatMap((ask) => {
      const step = submitCopilotInput(EMPTY_COPILOT_SESSION, ask, state, 0, () => 0);
      const chips = step.session.messages.at(-1)?.quickPrompts ?? [];
      return chips.flatMap((chip) => {
        const problem = problemWith(chip, scenario);
        return problem === null ? [] : [`"${chip}" after "${ask}": ${problem}`];
      });
    });
    expect(broken).toEqual([]);
  });
});
