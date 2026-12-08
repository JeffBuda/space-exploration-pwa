import { createInitialGameState } from '@/engine/gameStateMachine';
import { getAvailableContractsForPort } from '@/engine/contractEngine';
import type { DeliveryItem } from '@/lib/contractView';

const WORLD = createInitialGameState('test-seed');
const LISTING = getAvailableContractsForPort(
  { ...WORLD, gamePhase: 'SPACEPORT_JOB_BOARD' },
  'sol'
)[0];

/** A real active contract's delivery row; override `atDestination` / `blockReason` per test. */
export function deliveryItem(over: Partial<DeliveryItem> = {}): DeliveryItem {
  return {
    contract: { ...LISTING, acceptedAtElapsedSeconds: 0, remainingSeconds: 125 },
    atDestination: false,
    ...over,
  };
}
