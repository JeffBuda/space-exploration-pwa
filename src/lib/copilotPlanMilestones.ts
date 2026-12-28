/**
 * What a stretch of a plan gained, and the words for it. A beat of a plan ends when the ship
 * gains something: a new element, a scanned world or system, or an arrival. Labels are
 * fog-safe: they name only what `known` shows, so a plan never reveals what its own earlier
 * steps have yet to find (a world's elements before it is scanned, a system before it is charted).
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { ELEMENTS } from '@/lib/elements';
import { lookup } from '@/lib/records';
import { joinList } from './copilotPlanText';

export type Milestone =
  | {
      readonly kind: 'element';
      readonly symbols: readonly string[];
      readonly bodyId: string | null;
    }
  | { readonly kind: 'arrival'; readonly nodeId: string }
  | { readonly kind: 'body-scan'; readonly bodyId: string }
  | { readonly kind: 'system-scan'; readonly systemId: string };

function gained<T>(before: readonly T[], after: readonly T[]): T[] {
  const had = new Set(before);
  return after.filter((item) => !had.has(item));
}

function symbolsOf(atomicNumbers: readonly number[]): string[] {
  return ELEMENTS.filter((element) => atomicNumbers.includes(element.atomicNumber)).map(
    (element) => element.symbol
  );
}

/** The most valuable thing one step gained, or null when it only moved the ship toward one. */
export function milestoneOf(before: GameState, after: GameState): Milestone | null {
  const numbers = gained(before.discoveredElementIds, after.discoveredElementIds);
  if (numbers.length > 0) {
    return { kind: 'element', symbols: symbolsOf(numbers), bodyId: after.selectedBodyId };
  }
  if (after.gamePhase !== 'IN_TRANSIT' && after.currentLocationId !== before.currentLocationId) {
    return { kind: 'arrival', nodeId: after.currentLocationId };
  }
  const bodyId = gained(before.scannedBodyIds, after.scannedBodyIds).at(0);
  if (bodyId !== undefined) return { kind: 'body-scan', bodyId };
  const systemId = gained(before.scannedSystemIds, after.scannedSystemIds).at(0);
  return systemId === undefined ? null : { kind: 'system-scan', systemId };
}

function nodeName(known: GameState, nodeId: string): string | null {
  const charted =
    nodeId === known.currentLocationId ||
    known.revealedNodeIds.includes(nodeId) ||
    known.visitedSystemIds.includes(nodeId);
  return charted ? (lookup(known.universeNodes, nodeId)?.name ?? null) : null;
}

function bodyName(known: GameState, bodyId: string): string | null {
  const shown = (lookup(known.universeBodies, known.currentLocationId) ?? []).some(
    (body) => body.id === bodyId
  );
  if (!shown && !known.scannedBodyIds.includes(bodyId)) return null;
  for (const bodies of Object.values(known.universeBodies)) {
    const found = bodies.find((body) => body.id === bodyId);
    if (found !== undefined) return found.name;
  }
  return null;
}

function elementNames(symbols: readonly string[]): string {
  return joinList(
    symbols.map((symbol) => {
      const name = ELEMENTS.find((element) => element.symbol === symbol)?.name ?? symbol;
      return `${name} (${symbol})`;
    })
  );
}

function elementsShown(known: GameState, milestone: Extract<Milestone, { kind: 'element' }>) {
  const scanned = milestone.bodyId !== null && known.scannedBodyIds.includes(milestone.bodyId);
  const found = symbolsOf(known.discoveredElementIds);
  return scanned || milestone.symbols.every((symbol) => found.includes(symbol));
}

/** What the beat will do, in words that are safe to say before it has happened. */
export function plannedLabel(milestone: Milestone, known: GameState): string {
  switch (milestone.kind) {
    case 'element':
      return elementsShown(known, milestone)
        ? `Mine ${elementNames(milestone.symbols)}`
        : 'Mine something new';
    case 'arrival':
      return `Fly to ${nodeName(known, milestone.nodeId) ?? 'a new system'}`;
    case 'body-scan':
      return `Scan ${bodyName(known, milestone.bodyId) ?? 'a nearby world'}`;
    case 'system-scan':
      return `Scan ${nodeName(known, milestone.systemId) ?? 'a new system'}`;
  }
}

/** What the beat did, once it has happened. */
export function doneLabel(milestone: Milestone, known: GameState): string {
  switch (milestone.kind) {
    case 'element':
      return elementsShown(known, milestone)
        ? `Mined ${elementNames(milestone.symbols)}`
        : 'Mined something new';
    case 'arrival':
      return `Flew to ${nodeName(known, milestone.nodeId) ?? 'a new system'}`;
    case 'body-scan':
      return `Scanned ${bodyName(known, milestone.bodyId) ?? 'a nearby world'}`;
    case 'system-scan':
      return `Scanned ${nodeName(known, milestone.systemId) ?? 'a new system'}`;
  }
}
