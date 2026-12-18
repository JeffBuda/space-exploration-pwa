/**
 * Pure, deterministic Star Codex naming generator.
 *
 * Generates unique, non-Earth-catalog names for star systems using a curated pool
 * of short, recognizable surnames of famous astronomers, physicists, and mathematicians,
 * deduplicated with dash-numbered suffixes (e.g., `Kepler`, `Kepler-2`, `Kepler-3`).
 * Enforces IAU/astronomy-style designations for planets (`<Host Star> b`, `c`, `d`...)
 * and hierarchical designations for moons (`<Planet>-1`, `-2`...).
 *
 * Zero React, DOM, Date, or Math.random() dependencies. Never mutates inputs.
 */

// Curated pool of ~100 short, recognizable surnames of famous astronomers, physicists, and mathematicians.
// Pure ASCII, title-cased, ~3-8 characters each. 'Sol' is reserved for the starting system.
export const SCIENTIST_SURNAMES = [
  'Kepler',
  'Gauss',
  'Euler',
  'Fermi',
  'Dirac',
  'Hubble',
  'Sagan',
  'Halley',
  'Tycho',
  'Bohr',
  'Planck',
  'Curie',
  'Newton',
  'Leibniz',
  'Pascal',
  'Fermat',
  'Cauchy',
  'Abel',
  'Galois',
  'Riemann',
  'Hilbert',
  'Noether',
  'Turing',
  'Cantor',
  'Jacobi',
  'Lagrange',
  'Laplace',
  'Fourier',
  'Poincare',
  'Hardy',
  'Godel',
  'Boole',
  'Venn',
  'Nash',
  'Ohm',
  'Ampere',
  'Volta',
  'Tesla',
  'Hertz',
  'Joule',
  'Kelvin',
  'Mach',
  'Doppler',
  'Faraday',
  'Maxwell',
  'Lorentz',
  'Pauli',
  'Feynman',
  'Brahe',
  'Copernicus',
  'Galilei',
  'Cassini',
  'Messier',
  'Herschel',
  'Huygens',
  'Olbers',
  'Bessel',
  'Struve',
  'Kuiper',
  'Oort',
  'Drake',
  'Lowell',
  'Eddington',
  'Chandrasekhar',
  'Rubin',
  'Cannon',
  'Payne',
  'Leavitt',
  'Bell',
  'Hoyle',
  'Gamow',
  'Alpher',
  'Bethe',
  'Dyson',
  'Hawking',
  'Penrose',
  'Thorne',
  'Wheeler',
  'Landau',
  'Born',
  'Heisenberg',
  'Schrodinger',
  'Debroglie',
  'Compton',
  'Rutherford',
  'Thomson',
  'Dalton',
  'Avogadro',
  'Carnot',
  'Clausius',
  'Boltzmann',
  'Gibbs',
  'Nernst',
  'Snell',
  'Hooke',
  'Boyle',
  'Bernoulli',
  'Stokes',
  'Green',
  'Taylor',
  'Maclaurin',
  'Bayes',
  'Markov',
  'Kolmogorov',
  'Mandelbrot',
  'Erdos',
  'Wiles',
] as const;

export type SeededRng = () => number;

/**
 * FNV-1a 32-bit string hash for deterministic seed derivation.
 */
export function hashSeed(input: string): number {
  return Array.from(input).reduce(
    (h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0,
    2166136261 >>> 0
  );
}

/**
 * Pure Mulberry32 PRNG factory parameterized by seed string and numeric salt.
 */
export function createScopedRng(seedString: string, salt = 0): SeededRng {
  const state = { v: (hashSeed(seedString) + Math.imul(salt + 1, 0x9e3779b9)) >>> 0 };
  return () => {
    // PRNG state is intentionally mutable and encapsulated in the closure; no other engine layer observes it.
    // eslint-disable-next-line functional/immutable-data
    state.v = (state.v + 0x6d2b79f5) >>> 0;
    const t = Math.imul(state.v ^ (state.v >>> 15), 1 | state.v);
    const t2 = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t2 ^ (t2 >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickOne<T>(rng: SeededRng, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)];
}

export function randomIntInclusive(rng: SeededRng, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

/**
 * Converts a 1-based positive integer into base-26 lowercase letters:
 * 1 => 'a', 2 => 'b', 3 => 'c', ..., 26 => 'z', 27 => 'aa'.
 */
export function toBase26Lower(oneBasedIndex: number): string {
  const toChars = (n: number, acc: string): string => {
    if (n <= 0) return acc;
    const m = n - 1;
    return toChars(Math.floor(m / 26), String.fromCharCode(97 + (m % 26)) + acc);
  };
  return toChars(Math.max(1, Math.floor(oneBasedIndex)), '');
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

/**
 * Generates a unique Star Codex system name deterministically from
 * `(originalSeed, systemKey)` while preserving immutability of `usedNames`.
 * Selects from the curated SCIENTIST_SURNAMES pool and appends dash-numbered
 * suffixes (`-2`, `-3`, ...) on collision.
 */
export function generateCodexSystemName(
  originalSeed: string,
  systemKey: string,
  usedNames: ReadonlySet<string>
): NamedAllocationResult {
  const rng = createScopedRng(`${originalSeed}::system-name::${systemKey}`, 0);
  const candidate = pickOne(rng, SCIENTIST_SURNAMES);
  return registerUniqueName(candidate, usedNames);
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
