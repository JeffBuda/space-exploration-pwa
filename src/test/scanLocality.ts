/**
 * Test-only rule check (not shipped): a scan is relative to where the ship is. A system scan
 * charts the lanes of the system the ship is in; a body scan is of a body in that system. They are
 * two independent operations, and neither reaches another system. Only debug cheats and probes
 * already in flight (unmanned, they scan where they arrive) are exempt.
 */
import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import { lookup } from '@/lib/records';

const CLOCK_ACTIONS: ReadonlySet<GameAction['type']> = new Set(['TICK', 'TIME_SKIP_CLICK']);

function isExempt(before: GameState, action: GameAction, after: GameState): boolean {
  const probesMayArrive = CLOCK_ACTIONS.has(action.type) && before.activeProbes.length > 0;
  const newRun = after.originalSeed !== before.originalSeed;
  return action.type.startsWith('DEBUG_') || probesMayArrive || newRun;
}

function gained(before: readonly string[], after: readonly string[]): string[] {
  return after.filter((id) => !before.includes(id));
}

/** What `action` scanned away from the ship's location, or null when every scan was local. */
export function scanLocalityProblem(
  before: GameState,
  action: GameAction,
  after: GameState
): string | null {
  if (after === before || isExempt(before, action, after)) return null;
  const here = before.currentLocationId;
  const systemsHere = gained(before.scannedSystemIds, after.scannedSystemIds);
  const remoteSystem = systemsHere.find((id) => id !== here);
  if (remoteSystem !== undefined) {
    return `${action.type} scanned system "${remoteSystem}" while the ship was in "${here}"`;
  }
  const bodiesHere = (lookup(before.universeBodies, here) ?? []).map((body) => body.id);
  const remoteBody = gained(before.scannedBodyIds, after.scannedBodyIds).find(
    (id) => !bodiesHere.includes(id)
  );
  return remoteBody === undefined
    ? null
    : `${action.type} scanned body "${remoteBody}", which is not in "${here}"`;
}

/** Throws when `action` scanned a system or body away from the ship's location. */
export function assertScansStayLocal(
  before: GameState,
  action: GameAction,
  after: GameState
): void {
  const problem = scanLocalityProblem(before, action, after);
  if (problem !== null) throw new Error(problem);
}
