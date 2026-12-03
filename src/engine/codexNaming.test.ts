import { describe, expect, it } from 'vitest';
import {
  createScopedRng,
  generateCodexMoonName,
  generateCodexPlanetName,
  generateCodexSystemName,
  hashSeed,
  toBase26Lower,
} from './codexNaming';

const NEAR_EARTH_FORBIDDEN_PATTERNS = [
  /\btau ceti\b/i,
  /\bgliese\b/i,
  /\bgj[\s-]?\d/i,
  /\blhs[\s-]?\d/i,
  /\bbarnard/i,
  /\bwolf[\s-]?\d/i,
  /\bross[\s-]?\d/i,
  /\bluyten/i,
  /\bkapteyn/i,
  /\blalande/i,
  /\bproxima\b/i,
  /\bepsilon eridani\b/i,
  /\bepsilon indi\b/i,
  /\blacaille/i,
  /\bstruve/i,
  /\bgroombridge/i,
  /\bhd[\s-]?\d/i,
  /\bngc[\s-]?\d/i,
  /\bsystem \d+\b/i,
];

describe('codexNaming (pure & deterministic)', () => {
  it('produces identical hashSeed and PRNG outputs for identical seed and salt', () => {
    expect(hashSeed('seed-alpha')).toBe(hashSeed('seed-alpha'));
    expect(hashSeed('seed-alpha')).not.toBe(hashSeed('seed-beta'));

    const rngA = createScopedRng('seed-alpha::sys-001', 0);
    const rngB = createScopedRng('seed-alpha::sys-001', 0);
    const seqA = Array.from({ length: 10 }, () => rngA());
    const seqB = Array.from({ length: 10 }, () => rngB());

    expect(seqA).toEqual(seqB);
  });

  it('does not mutate an input usedNames Set', () => {
    const originalSet = new Set<string>(['Sol']);
    const frozenSnapshot = [...originalSet];

    const sysResult = generateCodexSystemName('seed-1', 'sys-001', originalSet);
    const planetResult = generateCodexPlanetName(sysResult.name, 0, sysResult.usedNames);
    const moonResult = generateCodexMoonName(planetResult.name, 0, planetResult.usedNames);

    expect([...originalSet]).toEqual(frozenSnapshot);
    expect(sysResult.usedNames).not.toBe(originalSet);
    expect(moonResult.usedNames.has(sysResult.name)).toBe(true);
    expect(moonResult.usedNames.has(planetResult.name)).toBe(true);
    expect(moonResult.usedNames.has(moonResult.name)).toBe(true);
  });

  it('generates non-Earth-catalog system names without collisions', () => {
    let used: ReadonlySet<string> = new Set(['Sol']);
    const generatedNames: string[] = [];

    for (let i = 1; i <= 100; i++) {
      const alloc = generateCodexSystemName('codex-seed-99', `sys-${i}`, used);
      used = alloc.usedNames;
      generatedNames.push(alloc.name);
    }

    expect(generatedNames).toHaveLength(100);
    expect(new Set(generatedNames).size).toBe(100);

    for (const name of generatedNames) {
      expect(name.trim().length).toBeGreaterThan(0);
      for (const pattern of NEAR_EARTH_FORBIDDEN_PATTERNS) {
        expect(name).not.toMatch(pattern);
      }
    }
  });

  it('formats planets as <Star> b, c, d... (skipping a) and moons as <Planet>-1, -2...', () => {
    expect(toBase26Lower(1)).toBe('a');
    expect(toBase26Lower(2)).toBe('b');

    let used: ReadonlySet<string> = new Set(['Sol', 'Kalthor']);
    const p0 = generateCodexPlanetName('Kalthor', 0, used);
    used = p0.usedNames;
    const p1 = generateCodexPlanetName('Kalthor', 1, used);
    used = p1.usedNames;
    const p2 = generateCodexPlanetName('Kalthor', 2, used);
    used = p2.usedNames;

    expect(p0.name).toBe('Kalthor b');
    expect(p1.name).toBe('Kalthor c');
    expect(p2.name).toBe('Kalthor d');

    const m0 = generateCodexMoonName(p0.name, 0, used);
    used = m0.usedNames;
    const m1 = generateCodexMoonName(p0.name, 1, used);

    expect(m0.name).toBe('Kalthor b-1');
    expect(m1.name).toBe('Kalthor b-2');
  });
});
