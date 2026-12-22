import type { Observation, ObservedSystemSummary } from '@/playkit/types';
import { count, flag, intsOf, listOf, recordOf, stringsOf, text } from './fields';
import type { Value } from '../vm/values';

function systemSummaryRecord(summary: ObservedSystemSummary): Value {
  return recordOf('system_summary', {
    id: text(summary.id),
    name: text(summary.name),
    has_spaceport: flag(summary.hasSpaceport),
    scanned: flag(summary.scanned),
    body_count: count(summary.bodyCount),
    scanned_body_count: count(summary.scannedBodyCount),
    planet_count: count(summary.planetCount),
    scanned_planet_count: count(summary.scannedPlanetCount),
    resource_hints: stringsOf(summary.resourceHints),
  });
}

/** `universe` (API.md section 2): revealed systems, scan flags, fog-safe system summaries, and known pirate edges. */
export function universeRecord(observation: Observation): Value {
  return recordOf('universe', {
    revealed: stringsOf(observation.revealedNodeIds),
    scanned_systems: stringsOf(observation.scannedSystemIds),
    systems: listOf(observation.revealedSystems, systemSummaryRecord),
    known_pirate_edges: stringsOf(observation.knownPirateEdgeIds),
  });
}

/** `codex` (API.md section 2): the elements the ship has discovered and whether one is waiting to be shown. */
export function codexRecord(observation: Observation): Value {
  return recordOf('codex', {
    discovered_elements: intsOf(observation.discoveredElementIds),
    pending_discovery: flag(observation.pendingDiscovery),
  });
}
