import { describe, expect, it } from 'vitest';
import type { GamePhase } from '@/engine/gameStateMachine.types';
import { resolveHelpText, type HelpTextState } from './helpText';

const ALL_PHASES: readonly GamePhase[] = [
  'INSTALL_GATE',
  'STAR_SYSTEM_HUB',
  'SPACEPORT_WELCOME',
  'SPACEPORT_MARKET',
  'IN_TRANSIT',
  'PIRATE_ENCOUNTER',
  'PIRATE_LOSS',
  'ORBITING_BODY',
  'LANDING_APPROACH',
  'MINING_PROBE_LANDER',
  'LANDED_MINING',
  'CODEX_VICTORY',
];

function makeState(overrides: Partial<HelpTextState> = {}): HelpTextState {
  return {
    gamePhase: 'STAR_SYSTEM_HUB',
    currentLocationId: 'sol',
    universeNodes: {
      sol: {
        id: 'sol',
        name: 'Sol',
        x: 0,
        y: 0,
        isDiscovered: true,
        hasSpaceport: true,
        isFrontier: false,
        safety: 'Safe',
        bodyCount: 3,
        resourceHints: [],
      },
    },
    activeRoute: [],
    selectedBodyId: null,
    scannedBodyIds: [],
    miningElement: null,
    ...overrides,
  };
}

describe('resolveHelpText', () => {
  it.each(ALL_PHASES)('explains the %s screen concisely', (gamePhase) => {
    const text = resolveHelpText(makeState({ gamePhase }));
    expect(text.length).toBeGreaterThan(0);
    expect(text.length).toBeLessThanOrEqual(125);
  });

  it('hub: offers Star Chart without a route, Continue Route with one', () => {
    expect(resolveHelpText(makeState())).toContain('Open Star Chart');
    const routed = resolveHelpText(makeState({ activeRoute: ['proxima'] }));
    expect(routed).toContain('Continue Route');
    expect(routed).not.toContain('Open Star Chart');
  });

  it('hub: mentions the spaceport only where one exists', () => {
    expect(resolveHelpText(makeState())).toContain('Back to Spaceport');
    expect(resolveHelpText(makeState({ currentLocationId: 'unknown' }))).not.toContain(
      'Back to Spaceport'
    );
  });

  it('spaceport: mentions Continue Route only with a plotted route', () => {
    const docked = makeState({ gamePhase: 'SPACEPORT_WELCOME' });
    expect(resolveHelpText(docked)).not.toContain('Continue Route');
    expect(resolveHelpText({ ...docked, activeRoute: ['proxima'] })).toContain('Continue Route');
  });

  it('orbiting: switches from scanning to landing once the body is scanned', () => {
    const orbiting = makeState({ gamePhase: 'ORBITING_BODY', selectedBodyId: 'earth' });
    expect(resolveHelpText(orbiting)).toContain('Accelerate Scan');
    const scanned = resolveHelpText({ ...orbiting, scannedBodyIds: ['earth'] });
    expect(scanned).toContain('Land');
  });

  it('mining: asks for an element first, then explains acceleration', () => {
    const landed = makeState({ gamePhase: 'LANDED_MINING' });
    expect(resolveHelpText(landed)).toContain('Pick an element');
    expect(resolveHelpText({ ...landed, miningElement: 'Fe' })).toContain('Tap to accelerate');
  });

  it('pirates: names the jammer sliders and the d100 skip', () => {
    const help = resolveHelpText(makeState({ gamePhase: 'PIRATE_ENCOUNTER' }));
    expect(help).toContain('Jammer');
    expect(help).toContain('Roll d100');
  });

  it('returns empty text for an unknown phase so the bar stays hidden', () => {
    expect(resolveHelpText(makeState({ gamePhase: 'NOPE' as GamePhase }))).toBe('');
  });

  it('is pure: same state, same text', () => {
    const state = makeState({ gamePhase: 'LANDING_APPROACH' });
    expect(resolveHelpText(state)).toBe(resolveHelpText(state));
  });
});
