import { describe, it, expect } from 'vitest';
import { buildCopilotState } from '@/test/copilotFixture';
import { getCopilotActionPolicy, type CopilotActionPolicy } from './copilotActionPolicy';
import { parseCopilotCommand } from './shipCopilotParser';

const LANDED = buildCopilotState({ gamePhase: 'LANDED_MINING', selectedBodyId: 'sol-earth' });

function policyOf(
  text: string,
  state = buildCopilotState(),
  confirmations = true
): CopilotActionPolicy | null {
  const proposal = parseCopilotCommand(text, state);
  return proposal ? getCopilotActionPolicy(proposal, confirmations) : null;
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

  it.each(['export', 'download transcript'])(
    '"%s" saves a file or copies text without asking, since it only reads',
    (text) => {
      expect(policyOf(text)).toBe('read-only');
    }
  );

  it.each([
    ['select kepler', buildCopilotState()],
    ['deselect', buildCopilotState({ activeRoute: ['kepler-186'] })],
    ['undo', buildCopilotState({ activeRoute: ['kepler-186'] })],
    ['orbit earth', buildCopilotState()],
    ['port', buildCopilotState()],
  ])('"%s" is harmless or undone by its pair, so it runs without confirmation', (text, state) => {
    expect(policyOf(text, state)).toBe('execute-without-confirmation');
  });

  it.each([
    ['scan', buildCopilotState({ scannedSystemIds: [] })],
    ['wait', buildCopilotState({ currentEnergy: 10 })],
    ['market', buildCopilotState({ gamePhase: 'SPACEPORT_WELCOME' })],
    ['undock', buildCopilotState({ gamePhase: 'SPACEPORT_WELCOME' })],
  ])('"%s" runs without confirmation', (text, state) => {
    expect(policyOf(text, state)).toBe('execute-without-confirmation');
  });

  it.each([
    ['warp', buildCopilotState({ activeRoute: ['kepler-186'] })],
    ['save route', buildCopilotState({ activeRoute: ['kepler-186'] })],
    [
      'land',
      buildCopilotState({
        gamePhase: 'ORBITING_BODY',
        selectedBodyId: 'sol-earth',
        scannedBodyIds: ['sol-earth'],
      }),
    ],
  ])('"%s" still asks first', (text, state) => {
    expect(policyOf(text, state)).toBe('requires-confirmation');
  });

  it('with confirmations off, a change that asks runs at once', () => {
    const state = buildCopilotState({ activeRoute: ['kepler-186'] });
    expect(policyOf('warp', state, false)).toBe('execute-without-confirmation');
  });

  it('probe launch ALWAYS requires 2-step confirmation, even when confirmations are off', () => {
    const armed = buildCopilotState({ probes: { recon_mk1: 1, recon_mk2: 0, recon_mk3: 0 } });
    expect(policyOf('probe recon NE', armed, true)).toBe('requires-confirmation');
    expect(policyOf('probe recon NE', armed, false)).toBe('requires-confirmation');
  });

  it('with confirmations off, a read is still a read', () => {
    expect(policyOf('status', buildCopilotState(), false)).toBe('read-only');
  });

  it.each([
    ['mien iron', LANDED],
    ['orbti earth', buildCopilotState()],
    [
      'landd',
      buildCopilotState({
        gamePhase: 'ORBITING_BODY',
        selectedBodyId: 'sol-earth',
        scannedBodyIds: ['sol-earth'],
      }),
    ],
  ])('"%s" was typo-read, so even a direct change asks first (US-CP-04)', (text, state) => {
    expect(policyOf(text, state)).toBe('requires-confirmation');
  });

  it('a typo-read order still runs at once when confirmations are off', () => {
    expect(policyOf('mien iron', LANDED, false)).toBe('execute-without-confirmation');
  });

  it('a typo-read read stays a read (US-CP-04)', () => {
    expect(policyOf('stauts')).toBe('read-only');
    expect(policyOf('crago')).toBe('read-only');
  });

  it.each([
    ['orbit erath', buildCopilotState()],
    ['select keplerr-186', buildCopilotState()],
    ['mine iorn', LANDED],
  ])(
    '"%s" names its target through a typo, so even a direct change asks first (US-CP-02)',
    (text, state) => {
      const proposal = parseCopilotCommand(text, state);
      expect(proposal?.audit?.resolvedVia).toBe('typo');
      expect(policyOf(text, state)).toBe('requires-confirmation');
    }
  );

  it('a typo target still runs at once when confirmations are off (US-CP-02)', () => {
    expect(policyOf('orbit erath', buildCopilotState(), false)).toBe(
      'execute-without-confirmation'
    );
  });

  it('a uniquely prefixed target is not a typo and runs without asking (US-CP-02)', () => {
    const proposal = parseCopilotCommand('orbit ear', buildCopilotState());
    expect(proposal?.audit?.resolvedVia).toBe('prefix');
    expect(policyOf('orbit ear')).toBe('execute-without-confirmation');
  });

  it('a typo-read target on a read stays a read (US-CP-02)', () => {
    expect(policyOf('tell me about erath')).toBe('read-only');
  });

  it('a mining command the planner refuses is not executable', () => {
    expect(policyOf('mine iron', buildCopilotState())).toBe('not-executable');
  });

  it('a line with no resolved command needs clarification', () => {
    expect(policyOf('mine', LANDED)).toBe('clarification-required');
  });
});
