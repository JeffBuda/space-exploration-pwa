import type { ActiveHop } from '@/engine/gameStateMachine.types';
import type { Observation } from '@/playkit/types';
import { count, countsOf, flag, optionalOf, real, recordOf, stringsOf, text } from './fields';
import type { Value } from '../vm/values';

/** `ship.hop` (API.md section 2). A hop started before totalSeconds existed reads as 0% progress, so total is remaining. */
function hopOf(observation: Observation): Value {
  return optionalOf(observation.activeHop, (hop: Readonly<ActiveHop>) =>
    recordOf('hop', {
      to: text(hop.toNodeId),
      remaining_seconds: real(hop.remainingSeconds),
      total_seconds: real(hop.totalSeconds ?? hop.remainingSeconds),
    })
  );
}

function cargoUsed(observation: Observation): number {
  return Object.values(observation.cargo).reduce((total, amount) => total + amount, 0);
}

/** `ship` (API.md section 2). `ship.hop.first_leg` is not built yet: API.md places it on the hop, but it describes the plotted route. */
export function shipRecord(observation: Observation): Value {
  return recordOf('ship', {
    phase: text(observation.gamePhase),
    credits: count(observation.credits),
    energy: real(observation.currentEnergy),
    max_energy: real(observation.maxEnergy),
    location: text(observation.currentLocationId),
    last_port: text(observation.lastSpaceportSystemId),
    cargo: countsOf(observation.cargo),
    cargo_used: count(cargoUsed(observation)),
    route: stringsOf(observation.activeRoute),
    saved_course: stringsOf(observation.savedCourse),
    hop: hopOf(observation),
    mining_element: optionalOf(observation.miningElement, text),
    endless: flag(observation.endlessMode),
  });
}
