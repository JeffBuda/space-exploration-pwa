/**
 * Global engine invariants: the rules every reducer step must keep. The engine suites assert
 * them after each action, and the hostile-payload suite asserts them for every hostile payload.
 */
import { expect } from 'vitest';
import type { GamePhase, GameState } from '@/engine/gameStateMachine.types';
import { TOTAL_CODEX_ELEMENTS } from '@/engine/constants';
import { LOST_PROBE_HISTORY_MAX, PROBE_TIER_IDS } from '@/engine/probeEngine';
import { assertValidDebugState } from './debugInvariants';

/** Compile-time exhaustive list: adding/removing a GamePhase breaks the build here. */
const PHASE_TABLE: Record<GamePhase, true> = {
  INSTALL_GATE: true,
  STAR_SYSTEM_HUB: true,
  SPACEPORT_WELCOME: true,
  SPACEPORT_MARKET: true,
  SPACEPORT_JOB_BOARD: true,
  SPACEPORT_BANK: true,
  IN_TRANSIT: true,
  PIRATE_LOSS: true,
  ORBITING_BODY: true,
  MINIGAME: true,
  LANDED_MINING: true,
  END_GAME: true,
};
export const ALL_PHASES = Object.keys(PHASE_TABLE) as GamePhase[];

export const hasDuplicates = (items: readonly unknown[]): boolean =>
  new Set(items).size !== items.length;

// ── Global invariants (asserted after every reduce) ─────────────────────────

/** `creditFloor` is the lowest balance the run may hold: 0 means no debt; the engine's bankruptcy limit allows debt. */
export function assertGameInvariants(state: GameState, label: string, creditFloor = 0): void {
  const ctx = `[${label}]`;
  assertValidDebugState(state.debug);
  expect(ALL_PHASES, `${ctx} valid gamePhase`).toContain(state.gamePhase);
  expect(Number.isInteger(state.credits), `${ctx} credits integer`).toBe(true);
  expect(state.credits, `${ctx} credits >= floor`).toBeGreaterThanOrEqual(creditFloor);
  expect(Number.isFinite(state.currentEnergy), `${ctx} energy finite`).toBe(true);
  expect(state.currentEnergy, `${ctx} energy >= 0`).toBeGreaterThanOrEqual(0);
  expect(state.currentEnergy, `${ctx} energy <= max`).toBeLessThanOrEqual(state.maxEnergy);
  for (const [symbol, qty] of Object.entries(state.cargo)) {
    expect(Number.isFinite(qty), `${ctx} cargo ${symbol} finite`).toBe(true);
    expect(qty, `${ctx} cargo ${symbol} >= 0`).toBeGreaterThanOrEqual(0);
  }
  expect(hasDuplicates(state.discoveredElementIds), `${ctx} discovered has no dupes`).toBe(false);
  for (const atomicNumber of state.discoveredElementIds) {
    expect(Number.isInteger(atomicNumber), `${ctx} atomic number integer`).toBe(true);
    expect(atomicNumber).toBeGreaterThanOrEqual(1);
    expect(atomicNumber).toBeLessThanOrEqual(TOTAL_CODEX_ELEMENTS);
  }
  expect(hasDuplicates(state.revealedNodeIds), `${ctx} revealed has no dupes`).toBe(false);
  for (const id of state.revealedNodeIds) {
    expect(state.universeNodes[id], `${ctx} revealed ${id} exists`).toBeDefined();
  }
  expect(hasDuplicates(state.scannedSystemIds), `${ctx} scanned has no dupes`).toBe(false);
  for (const id of state.scannedSystemIds) {
    expect(state.revealedNodeIds, `${ctx} scanned ${id} is revealed`).toContain(id);
  }
  const laneIds = new Set(state.universeEdges.map((e) => e.id));
  for (const id of state.probeChartedEdgeIds) {
    expect(laneIds.has(id), `${ctx} probe-charted lane ${id} exists`).toBe(true);
  }
  for (const id of [...state.knownPirateEdgeIds, ...state.knownClearEdgeIds]) {
    expect(laneIds.has(id), `${ctx} known lane ${id} exists`).toBe(true);
  }
  const knownPirated = new Set(state.knownPirateEdgeIds);
  expect(
    state.knownClearEdgeIds.some((id) => knownPirated.has(id)),
    `${ctx} no lane is known both pirated and clear`
  ).toBe(false);
  for (const tier of PROBE_TIER_IDS) {
    expect(Number.isInteger(state.probes[tier]), `${ctx} ${tier} count integer`).toBe(true);
    expect(state.probes[tier], `${ctx} ${tier} count >= 0`).toBeGreaterThanOrEqual(0);
  }
  for (const probe of state.activeProbes) {
    expect(hasDuplicates(probe.visitedNodeIds), `${ctx} probe never revisits`).toBe(false);
    expect(probe.remainingRangeLY, `${ctx} probe range >= 0`).toBeGreaterThanOrEqual(0);
  }
  const lost = state.lostProbes ?? [];
  expect(lost.length, `${ctx} lost-probe history is capped`).toBeLessThanOrEqual(
    LOST_PROBE_HISTORY_MAX
  );
  const probeNames = [...state.activeProbes, ...lost].flatMap((probe) =>
    probe.name === undefined ? [] : [probe.name]
  );
  expect(hasDuplicates(probeNames), `${ctx} probe names are unique`).toBe(false);
}
