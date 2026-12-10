import type { GameState } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '../copilotFixture';

export interface NluScenario {
  readonly state: GameState;
  /** Names the Co-Pilot must not say unless the player typed them first. */
  readonly hiddenNames: readonly string[];
}

const HIDDEN_NAMES: readonly string[] = ['Ghost'];

const scenario = (state: GameState): NluScenario => ({ state, hiddenNames: HIDDEN_NAMES });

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
]);
