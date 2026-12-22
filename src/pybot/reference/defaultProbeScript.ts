/**
 * Default Phase 1 Recon Probe script (PLAN.md §3.2 & §4.2).
 * Uses ONLY explicit imports — zero wildcard imports and zero ambient globals.
 */
export const DEFAULT_RECON_PROBE_SOURCE = `from pybot.telemetry import ping_status, remaining_range
from pybot.sensors import scan_system, scan_body, catalog_elements, known_bodies
from pybot.nav import next_hop_toward, available_bearings
from pybot.log import emit


def main():
    status = ping_status()
    if not status.system_scanned:
        emit("Scanning system " + status.current_node, "info")
        return scan_system()
    bodies = known_bodies()
    for body in bodies:
        if not body.scanned:
            emit("Scanning body " + body.name, "info")
            return scan_body(body.id)
    for body in bodies:
        if body.scanned and len(body.elements) > 0 and not body.elements_cataloged:
            emit("Cataloging elements in " + status.current_node, "info")
            return catalog_elements()
    bearings = available_bearings()
    if len(bearings) == 0 or remaining_range() <= 0:
        emit("No outbound hop from " + status.current_node, "warn")
        return None
    target_bearing = status.resolved_direction
    if target_bearing not in bearings:
        target_bearing = bearings[0]
    emit("Advancing toward " + target_bearing, "info")
    return next_hop_toward(target_bearing)
`;
