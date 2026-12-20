import type { Observation } from '@/playkit/types';
import { flag, intsOf, recordOf, stringsOf } from './fields';
import type { Value } from '../vm/values';

/** `universe` (API.md section 2). `neighbours(id)` and `lanes_from(id)` need methods on a record, which the VM does not have yet. */
export function universeRecord(observation: Observation): Value {
  return recordOf('universe', {
    revealed: stringsOf(observation.revealedNodeIds),
    scanned_systems: stringsOf(observation.scannedSystemIds),
  });
}

/** `codex` (API.md section 2): the elements the ship has discovered and whether one is waiting to be shown. */
export function codexRecord(observation: Observation): Value {
  return recordOf('codex', {
    discovered_elements: intsOf(observation.discoveredElementIds),
    pending_discovery: flag(observation.pendingDiscovery),
  });
}
