import type { Observation, ObservedBody } from '@/playkit/types';
import { flag, listOf, optionalOf, recordOf, stringsOf, text } from './fields';
import type { Value } from '../vm/values';

/** `body` (API.md section 2). Safety and minable elements are empty until a scan, as observe() gives them. */
export function bodyRecord(body: ObservedBody): Value {
  return recordOf('body', {
    id: text(body.id),
    name: text(body.name),
    kind: text(body.kind),
    scanned: flag(body.scanned),
    resource_hints: stringsOf(body.resourceHints),
    safety: optionalOf(body.safety, text),
    minable: stringsOf(body.minableElements),
  });
}

function selectedBodyOf(observation: Observation): Value {
  const selected = observation.bodies.find((body) => body.id === observation.selectedBodyId);
  return optionalOf(selected, bodyRecord);
}

/** `system` (API.md section 2): the system the ship is in. */
export function systemRecord(observation: Observation): Value {
  return recordOf('system', {
    id: text(observation.currentLocationId),
    has_spaceport: flag(observation.systemHasSpaceport),
    scanned: flag(observation.scannedSystemIds.includes(observation.currentLocationId)),
    bodies: listOf(observation.bodies, bodyRecord),
    selected_body: selectedBodyOf(observation),
    destination_has_spaceport: flag(observation.destinationHasSpaceport),
  });
}
