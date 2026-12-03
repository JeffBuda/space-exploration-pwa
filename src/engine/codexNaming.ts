/**
 * Pure, deterministic Star Codex naming generator.
 *
 * Generates unique, non-Earth-catalog names for star systems and enforces
 * IAU/astronomy-style designations for planets (`<Host Star> b`, `c`, `d`...)
 * and hierarchical designations for moons (`<Planet>-1`, `-2`...).
 *
 * Zero React, DOM, Date, or Math.random() dependencies. Never mutates inputs.
 */

const ONSETS = [
  'v',
  'k',
  'z',
  'th',
  'dr',
  'syr',
  'kal',
  'mor',
  'vel',
  'kor',
  'thal',
  'qor',
  'zel',
  'bryn',
  'nyx',
  'tor',
] as const;

const VOWELS = ['a', 'e', 'i', 'o', 'u', 'ae', 'io', 'ou', 'ar', 'en', 'or', 'ul'] as const;

const CODAS = ['n', 'r', 'th', 'x', 's', 'm', 'l', 'k', 'on', 'is', 'ar', 'os', 'ek'] as const;

const CODEX_PREFIXES = ['CX', 'VR', 'ND', 'SK', 'OB', 'ZR', 'AX', 'TL'] as const;
const CODEX_SECTOR_TAGS = ['A', 'B', 'C', 'D'] as const;
const CODEX_TERMS = ['Reach', 'Spire', 'Basin', 'Drift', 'Vault', 'Margin'] as const;

export type SeededRng = () => number;

/**
 * FNV-1a 32-bit string hash for deterministic seed derivation.
 */
export function hashSeed(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

/**
 * Pure Mulberry32 PRNG factory parameterized by seed string and numeric salt.
 */
export function createScopedRng(seedString: string, salt = 0): SeededRng {
  let state = (hashSeed(seedString) + Math.imul(salt + 1, 0x9e3779b9)) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickOne<T>(rng: SeededRng, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)];
}

export function randomIntInclusive(rng: SeededRng, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

function buildSyllableName(rng: SeededRng): string {
  const syllableCount = rng() > 0.65 ? 3 : 2;
  const parts = Array.from({ length: syllableCount }, (_, index) => {
    const onset = pickOne(rng, ONSETS);
    const vowel = pickOne(rng, VOWELS);
    const needsCoda = index === syllableCount - 1 || rng() > 0.55;
    const coda = needsCoda ? pickOne(rng, CODAS) : '';
    return `${onset}${vowel}${coda}`;
  });
  const word = parts.join('');
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/**
 * Converts a 1-based positive integer into base-26 lowercase letters:
 * 1 => 'a', 2 => 'b', 3 => 'c', ..., 26 => 'z', 27 => 'aa'.
 */
export function toBase26Lower(oneBasedIndex: number): string {
  let n = Math.max(1, Math.floor(oneBasedIndex));
  let result = '';
  while (n > 0) {
    n -= 1;
    result = String.fromCharCode(97 + (n % 26)) + result;
    n = Math.floor(n / 26);
  }
  return result;
}

export interface NamedAllocationResult {
  readonly name: string;
  readonly usedNames: ReadonlySet<string>;
}

function withUniqueSuffix(
  candidate: string,
  usedNames: ReadonlySet<string>,
  suffixIndex: number
): string {
  const suffixed = `${candidate}-${suffixIndex}`;
  return usedNames.has(suffixed)
    ? withUniqueSuffix(candidate, usedNames, suffixIndex + 1)
    : suffixed;
}

function registerUniqueName(
  candidate: string,
  usedNames: ReadonlySet<string>
): NamedAllocationResult {
  if (!usedNames.has(candidate)) {
    return { name: candidate, usedNames: new Set([...usedNames, candidate]) };
  }
  const unique = withUniqueSuffix(candidate, usedNames, 2);
  return { name: unique, usedNames: new Set([...usedNames, unique]) };
}

function buildCodexCandidate(rng: SeededRng, archetypeRoll: number): string {
  if (archetypeRoll < 0.5) return buildSyllableName(rng);
  if (archetypeRoll < 0.8) {
    const sectorTag = rng() > 0.65 ? `-${pickOne(rng, CODEX_SECTOR_TAGS)}` : '';
    return `${pickOne(rng, CODEX_PREFIXES)}-${randomIntInclusive(rng, 100, 999)}${sectorTag}`;
  }
  return `${buildSyllableName(rng)} ${pickOne(rng, CODEX_TERMS)}`;
}

/**
 * Generates a unique Star Codex system name deterministically from
 * `(originalSeed, systemKey)` while preserving immutability of `usedNames`.
 */
export function generateCodexSystemName(
  originalSeed: string,
  systemKey: string,
  usedNames: ReadonlySet<string>
): NamedAllocationResult {
  const tryAttempt = (attempt: number): string | null => {
    if (attempt >= 24) return null;
    const rng = createScopedRng(`${originalSeed}::system-name::${systemKey}`, attempt);
    const candidate = buildCodexCandidate(rng, rng());
    return !usedNames.has(candidate) ? candidate : tryAttempt(attempt + 1);
  };

  const found = tryAttempt(0);
  if (found !== null) {
    return { name: found, usedNames: new Set([...usedNames, found]) };
  }

  const fallbackRng = createScopedRng(`${originalSeed}::system-name-fallback::${systemKey}`);
  return registerUniqueName(`CX-${randomIntInclusive(fallbackRng, 1000, 9999)}`, usedNames);
}

/**
 * Astronomy-style exoplanet designation:
 * `<HostStar> b`, `<HostStar> c`, `<HostStar> d`... (starts at `b` for `planetIndex = 0`).
 */
export function generateCodexPlanetName(
  hostStarName: string,
  planetIndex: number,
  usedNames: ReadonlySet<string>
): NamedAllocationResult {
  // 0 -> 'b', 1 -> 'c', 2 -> 'd' ... (astronomy convention skips 'a').
  const letter = toBase26Lower(Math.max(0, planetIndex) + 2);
  return registerUniqueName(`${hostStarName} ${letter}`, usedNames);
}

/**
 * Hierarchical moon designation:
 * `<PlanetName>-1`, `<PlanetName>-2`... (starts at `1` for `moonIndex = 0`).
 */
export function generateCodexMoonName(
  planetName: string,
  moonIndex: number,
  usedNames: ReadonlySet<string>
): NamedAllocationResult {
  return registerUniqueName(`${planetName}-${Math.max(0, moonIndex) + 1}`, usedNames);
}
