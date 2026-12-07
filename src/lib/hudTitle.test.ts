import { describe, expect, it } from 'vitest';
import { formatHudEnergy, resolveHudRegenLabel, resolveHudTitle } from './hudTitle';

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

describe('resolveHudTitle / resolveHudRegenLabel', () => {
  it('titles a transit hop and labels regen', () => {
    expect(
      resolveHudTitle({
        gamePhase: 'IN_TRANSIT',
        locationName: 'Sol',
        hopFromName: 'Sol',
        hopToName: 'Proxima',
      })
    ).toBe('Traveling Sol → Proxima');
    expect(resolveHudRegenLabel('IN_TRANSIT')).toBe('+1.0 EN/m');
    expect(resolveHudRegenLabel('LANDED_MINING')).toBe('0 EN/m (Mining)');
    expect(resolveHudRegenLabel('STAR_SYSTEM_HUB')).toBeUndefined();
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
