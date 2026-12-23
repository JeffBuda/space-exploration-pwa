/**
 * Default Phase 1 Recon Probe script using `pybot.fluent.v1.probe` (PLAN.md §3.2 & §4.2).
 * Uses ONLY explicit imports — zero wildcard imports and zero ambient globals.
 */
export const DEFAULT_RECON_PROBE_SOURCE = `# Default Recon Probe script using the fluent v1 probe API.
from pybot.fluent.v1.probe import log, notes, recon


def survey_current_system():
    # Scan the current star system, each unscanned body, and catalog discovered elements.
    action = recon.scan_system_and_bodies()
    if action is not None:
        log.info("Surveying " + recon.current_system())
    return action


def advance_onward():
    # Advance one hop along our resolved compass bearing if range allows.
    hop = recon.advance()
    if hop is None:
        log.warn("No outbound hop from " + recon.current_system())
        return None
    # Count completed hops in persistent probe notes across turns.
    hops = notes.increment("hops")
    log.info("Hop " + str(hops) + " departing " + recon.current_system())
    return hop


def main():
    # Finish scanning and cataloging the current system before hopping to the next one.
    return recon.first_action([survey_current_system, advance_onward])
`;
