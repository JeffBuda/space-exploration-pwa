import { describe, expect, it } from 'vitest';
import { buildCopilotState } from '@/test/copilotFixture';
import { matchConfirmationRequest } from './copilotConfirmationMode';
import { EMPTY_COPILOT_SESSION, submitCopilotInput, type CopilotStep } from './copilotSession';
import type { CopilotSession } from './copilotTypes';

const NOW = Date.UTC(2026, 0, 2, 3, 4, 5);
const HUB = buildCopilotState();
const OFF_SESSION: CopilotSession = { ...EMPTY_COPILOT_SESSION, confirmations: false };

function send(session: CopilotSession, text: string, state = HUB): CopilotStep {
  return submitCopilotInput(session, text, state, NOW, () => 0);
}

function lastReply(step: CopilotStep): string {
  return step.session.messages[step.session.messages.length - 1].text;
}

describe('reading the confirmation switch', () => {
  it.each([
    'disable confirmation',
    'Disable confirmations',
    'turn off confirmations',
    'turn confirmation off',
    'switch off the proceed prompt',
    'please disable the confirmation prompts',
    'confirmations off',
    'stop asking me to confirm',
    'stop asking me for confirmation',
    "don't ask me to confirm",
    'do not ask for confirmation',
    'never ask me to confirm',
    'no more confirmations',
    'skip confirmations',
    'auto-confirm',
    'could you turn off confirmations please',
  ])('"%s" turns confirmations off', (text) => {
    expect(matchConfirmationRequest(text)).toBe('off');
  });

  it.each([
    'enable confirmation',
    'Enable confirmations.',
    'turn on confirmations',
    'turn confirmations back on',
    'confirmations on',
    'ask me before acting',
    'ask me to confirm',
    'ask for confirmation again',
    'start asking me to confirm again',
    'always confirm',
    'require confirmation',
  ])('"%s" turns confirmations on', (text) => {
    expect(matchConfirmationRequest(text)).toBe('on');
  });

  it.each([
    'are confirmations on?',
    'are confirmations off',
    'confirmation status',
    'do you still ask me to confirm?',
  ])('"%s" asks what the switch is', (text) => {
    expect(matchConfirmationRequest(text)).toBe('ask');
  });

  it.each([
    'scan',
    'yes',
    'confirm',
    'cancel',
    'warp',
    'turn off the lights',
    'should I disable confirmations and warp',
    'confirm the contract',
    'ask me about the market',
  ])('"%s" is not a request about the switch', (text) => {
    expect(matchConfirmationRequest(text)).toBeNull();
  });
});

describe('the switch in a session', () => {
  it('starts on', () => {
    expect(EMPTY_COPILOT_SESSION.confirmations).toBe(true);
  });

  it('turns off and says what that means, with no action', () => {
    const step = send(EMPTY_COPILOT_SESSION, 'disable confirmation');
    expect(step.session.confirmations).toBe(false);
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
    expect(lastReply(step)).toContain('confirmations are off');
    expect(lastReply(step)).toContain('enable confirmation');
  });

  it('turns back on', () => {
    const step = send(OFF_SESSION, 'enable confirmation');
    expect(step.session.confirmations).toBe(true);
    expect(lastReply(step)).toContain('confirmations are on');
  });

  it('says so when it is already in the asked state, and changes nothing', () => {
    expect(lastReply(send(OFF_SESSION, 'turn off confirmations'))).toContain('already off');
    expect(lastReply(send(EMPTY_COPILOT_SESSION, 'enable confirmations'))).toContain('already on');
  });

  it('reports the current setting without changing it', () => {
    const on = send(EMPTY_COPILOT_SESSION, 'are confirmations on?');
    expect(on.session.confirmations).toBe(true);
    expect(lastReply(on)).toContain('Confirmations are on');
    const off = send(OFF_SESSION, 'are confirmations on?');
    expect(off.session.confirmations).toBe(false);
    expect(lastReply(off)).toContain('Confirmations are off');
  });

  it('keeps a waiting proposal in view when the switch is flipped', () => {
    const offered = send(
      EMPTY_COPILOT_SESSION,
      'save route',
      buildCopilotState({ activeRoute: ['kepler-186'] })
    );
    expect(offered.session.pending).not.toBeNull();
    const flipped = send(offered.session, 'disable confirmation');
    expect(flipped.session.pending).not.toBeNull();
    expect(lastReply(flipped)).toContain('Still waiting on');
  });
});

describe('orders with confirmations off', () => {
  it('runs a change that normally asks "Proceed?" at once', () => {
    const asked = send(
      EMPTY_COPILOT_SESSION,
      'save route',
      buildCopilotState({ activeRoute: ['kepler-186'] })
    );
    expect(asked.session.pending).not.toBeNull();
    const direct = send(
      OFF_SESSION,
      'save route',
      buildCopilotState({ activeRoute: ['kepler-186'] })
    );
    expect(direct.session.pending).toBeNull();
    expect(direct.actions).toEqual([{ type: 'SAVE_ROUTE_SLOT' }]);
  });

  it('still refuses what the planner blocks', () => {
    const step = send(OFF_SESSION, 'warp');
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
    expect(lastReply(step)).toContain('No route is plotted');
  });

  it('runs the one change of a compound line at once', () => {
    const state = buildCopilotState({ currentLocationId: 'tesla' });
    const line = 'Check my energy, and if I have enough, scan.';
    const asked = send(EMPTY_COPILOT_SESSION, line, state);
    expect(asked.session.pending).not.toBeNull();
    expect(asked.actions).toEqual([]);
    const direct = send(OFF_SESSION, line, state);
    expect(direct.session.pending).toBeNull();
    expect(direct.actions.length).toBeGreaterThan(0);
  });
});
