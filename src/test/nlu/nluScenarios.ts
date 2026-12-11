import type { GameState } from '@/engine/gameStateMachine.types';
import { launchProbe } from '@/engine/probeEngine';
import { buildCopilotState } from '../copilotFixture';

export interface NluScenario {
  readonly state: GameState;
  /** Names the Co-Pilot must not say unless the player typed them first. */
  readonly hiddenNames: readonly string[];
}

const HIDDEN_NAMES: readonly string[] = ['Ghost'];

const scenario = (state: GameState): NluScenario => ({ state, hiddenNames: HIDDEN_NAMES });

/** Two probes launched east from Sol and both still at Sol: probe 1 Recon, probe 2 Survey. */
function twoProbesFlying(): GameState {
  const owned = buildCopilotState({ probes: { recon: 1, survey: 1 } });
  return launchProbe(launchProbe(owned, 'recon', 'E'), 'survey', 'E');
}

/** Named game states the corpus rows refer to. Every state comes from the shared fixture. */
export const NLU_SCENARIOS: ReadonlyMap<string, NluScenario> = new Map<string, NluScenario>([
  ['hub-sol', scenario(buildCopilotState())],
  [
    'hub-unscanned',
    scenario(buildCopilotState({ currentLocationId: 'kepler-186', scannedSystemIds: ['sol'] })),
  ],
  [
    'in-transit',
    scenario(
      buildCopilotState({
        gamePhase: 'IN_TRANSIT',
        activeHop: {
          fromNodeId: 'sol',
          toNodeId: 'kepler-186',
          remainingSeconds: 177,
          energyCost: 5,
        },
      })
    ),
  ],
  ['hub-routed', scenario(buildCopilotState({ activeRoute: ['kepler-186'] }))],
  ['landed', scenario(buildCopilotState({ gamePhase: 'LANDED_MINING' }))],
  [
    'market',
    scenario(buildCopilotState({ gamePhase: 'SPACEPORT_MARKET', credits: 1000, cargo: {} })),
  ],
  [
    'market-broke',
    scenario(buildCopilotState({ gamePhase: 'SPACEPORT_MARKET', credits: 0, cargo: {} })),
  ],
  ['low-energy', scenario(buildCopilotState({ currentEnergy: 3 }))],
  ['probes-flying', scenario(twoProbesFlying())],
]);
