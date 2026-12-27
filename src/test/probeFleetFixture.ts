import type { GameState } from '@/engine/gameStateMachine.types';
import { advanceProbesBySeconds, launchProbe } from '@/engine/probeEngine';
import { buildCopilotState } from '@/test/copilotFixture';

/** Long enough for any probe of the fixture sector to run out of lanes or range. */
const LONG_FLIGHT_SECONDS = 100_000;

const IRON = 26;

/**
 * The sector's fleet: Aldrin-1 flew east until it lost contact, having cataloged Iron, and
 * Amundsen-1 has just left Sol heading east. Both are named by launch order.
 */
export function probeFleetState(): GameState {
  const armed = buildCopilotState({ probes: { recon_mk1: 2, recon_mk2: 0, recon_mk3: 0 } });
  const retired = advanceProbesBySeconds(launchProbe(armed, 'recon_mk1', 'E'), LONG_FLIGHT_SECONDS);
  const lostProbes = (retired.lostProbes ?? []).map((lost) => ({
    ...lost,
    elementsCatalogedCount: 1,
    findings: { bodyIds: [], elementIds: [IRON] },
  }));
  return launchProbe({ ...retired, lostProbes }, 'recon_mk1', 'E');
}
