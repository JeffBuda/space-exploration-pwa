/**
 * What an AutoBot charter still has to do in the system the ship is in: the duties the objective
 * and the standing orders ask for, and whether they are finished. Shared by the planner and the
 * reducer handler that counts a surveyed system, so both always agree. Pure.
 */
import { lookup } from '@/lib/records';
import type { AutoBotCharter, CelestialBody, GameState } from './gameStateMachine.types';

export interface AutoBotDuties {
  readonly system: boolean;
  readonly bodies: boolean;
}

/** The single-system objectives fix their own duty; the others follow the standing orders. */
export function dutiesOf(charter: AutoBotCharter): AutoBotDuties {
  switch (charter.objective) {
    case 'SCAN_CURRENT_SYSTEM':
      return { system: true, bodies: false };
    case 'SCAN_LOCAL_BODIES':
      return { system: false, bodies: true };
    case 'SURVEY_SYSTEMS':
    case 'ROUTE_AND_SCAN':
      return { system: charter.orders.scanSystems, bodies: charter.orders.scanBodies };
  }
}

/** A route charter only works at its target; the other objectives work wherever the ship stops. */
export function dutiesApplyAt(charter: AutoBotCharter, systemId: string): boolean {
  return charter.objective !== 'ROUTE_AND_SCAN' || charter.targetSystemId === systemId;
}

/** The bodies of `systemId` the filter lets AutoBot scan. */
export function eligibleBodies(
  state: Readonly<GameState>,
  systemId: string
): readonly CelestialBody[] {
  const bodies = lookup(state.universeBodies, systemId) ?? [];
  return state.autobot.orders.bodyFilter === 'PLANETS_ONLY'
    ? bodies.filter((body) => body.kind === 'planet')
    : bodies;
}

export function pendingBodies(
  state: Readonly<GameState>,
  systemId: string
): readonly CelestialBody[] {
  return eligibleBodies(state, systemId).filter((body) => !state.scannedBodyIds.includes(body.id));
}

/** True when the charter has nothing left to scan in the system the ship is in. */
export function dutiesDoneHere(state: Readonly<GameState>): boolean {
  const here = state.currentLocationId;
  const duties = dutiesOf(state.autobot);
  const systemDone = !duties.system || state.scannedSystemIds.includes(here);
  const bodiesDone = !duties.bodies || pendingBodies(state, here).length === 0;
  return systemDone && bodiesDone;
}

/**
 * True when the ship is parked in a system whose duties are finished and that no earlier step of
 * this charter has counted yet: the one system the stored counters are about to gain.
 */
export function hasUncountedSurvey(state: Readonly<GameState>): boolean {
  const charter = state.autobot;
  const here = state.currentLocationId;
  return (
    state.activeHop === null &&
    dutiesApplyAt(charter, here) &&
    !charter.visitedCharterSystemIds.includes(here) &&
    dutiesDoneHere(state)
  );
}

/** Systems surveyed so far, counting the current one when its duties are already finished. */
export function surveyedSoFar(state: Readonly<GameState>): number {
  return state.autobot.systemsSurveyedCount + (hasUncountedSurvey(state) ? 1 : 0);
}
