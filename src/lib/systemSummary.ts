import type { CelestialBody } from '@/engine/gameStateMachine.types';
import { getElementBySymbol } from '@/lib/game';

/** What the Travel screen shows about one end of a hop. */
export interface SystemSummary {
  name: string;
  planets: number;
  moons: number;
  /** Names of minerals found on scanned bodies; empty when nothing here has been scanned. */
  minerals: readonly string[];
}

/** Counts bodies and lists minerals known from scanned bodies (fog-of-war respected). */
export function summarizeSystem(
  name: string,
  bodies: readonly CelestialBody[],
  scannedBodyIds: readonly string[]
): SystemSummary {
  const symbols = new Set<string>();
  for (const body of bodies) {
    if (!scannedBodyIds.includes(body.id)) continue;
    for (const symbol of body.minableElements) symbols.add(symbol);
  }
  return {
    name,
    planets: bodies.filter((b) => b.kind === 'planet').length,
    moons: bodies.filter((b) => b.kind === 'moon').length,
    minerals: [...symbols]
      .map((s) => getElementBySymbol(s)?.name ?? s)
      .sort((a, b) => a.localeCompare(b)),
  };
}
