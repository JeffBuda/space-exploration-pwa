import { describe, expect, it } from 'vitest';
import { formatHudEnergy, resolveHudTitle } from './hudTitle';

describe('formatHudEnergy', () => {
  it.each([
    [45.311066666666775, 45],
    [80.00798333333333, 80],
    [99.9999, 99],
    [50, 50],
    [0, 0],
    [-0.4, 0],
  ])('formats %s as whole EN %s', (raw, shown) => {
    expect(formatHudEnergy(raw)).toBe(shown);
  });

  it('tolerates float drift just under a whole number', () => {
    expect(formatHudEnergy(49.99999999999)).toBe(50);
  });
});

describe('resolveHudTitle', () => {
  it('titles a transit hop', () => {
    expect(
      resolveHudTitle({
        gamePhase: 'IN_TRANSIT',
        locationName: 'Sol',
        hopFromName: 'Sol',
        hopToName: 'Proxima',
      })
    ).toBe('Traveling Sol → Proxima');
  });

  it('names the body when orbiting or mining it', () => {
    const base = { locationName: 'Sol', bodyName: 'Kepler b' };
    expect(resolveHudTitle({ ...base, gamePhase: 'ORBITING_BODY' })).toBe('Orbiting Kepler b');
    expect(resolveHudTitle({ ...base, gamePhase: 'LANDED_MINING' })).toBe('Mining on Kepler b');
  });

  it('has a neutral fallback when the body cannot be named', () => {
    const base = { locationName: 'Sol' };
    expect(resolveHudTitle({ ...base, gamePhase: 'ORBITING_BODY' })).toBe('Orbiting Body');
    expect(resolveHudTitle({ ...base, gamePhase: 'LANDED_MINING' })).toBe('Mining on Surface');
  });
});

describe('HUD titles never truncate', () => {
  const PHASES = [
    'STAR_SYSTEM_HUB',
    'LANDING_APPROACH',
    'MINING_PROBE_LANDER',
    'SPACEPORT_JOB_BOARD',
    'CODEX_VICTORY',
    'INSTALL_GATE',
    'SPACEPORT_WELCOME',
    'SPACEPORT_MARKET',
    'ORBITING_BODY',
    'LANDED_MINING',
    'IN_TRANSIT',
    'MINIGAME',
    'PIRATE_LOSS',
  ];

  it.each(PHASES)('%s stays within 24 characters', (gamePhase) => {
    const title = resolveHudTitle({
      gamePhase,
      locationName: 'Sol',
      hopFromName: 'Sol',
      hopToName: 'Proxima',
      bodyName: 'Kepler b',
    });
    expect(title.length).toBeLessThanOrEqual(24);
  });

  it('keeps the destination out of the pirate titles and says Spaceport once', () => {
    const ctx = { locationName: 'Sol', hopToName: 'Proxima Centauri' };
    expect(resolveHudTitle({ ...ctx, gamePhase: 'MINIGAME', minigameTitle: 'Pirate Ambush' })).toBe(
      'Pirate Ambush'
    );
    expect(resolveHudTitle({ ...ctx, gamePhase: 'MINIGAME' })).toBe('Minigame');
    expect(resolveHudTitle({ ...ctx, gamePhase: 'PIRATE_LOSS' })).toBe('Cargo Lost');
    expect(resolveHudTitle({ ...ctx, gamePhase: 'SPACEPORT_MARKET' })).toBe('In Spaceport Sol');
  });
});
