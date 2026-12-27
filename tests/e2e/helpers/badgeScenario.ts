import type { GameState } from '../../../src/lib/universe';
import { N1, SOL_BODY, baseSeed } from './phaseScenarios';

type Contract = GameState['activeContracts'][number];
type Freighter = NonNullable<GameState['hackBots']>[number];

/** Far past any test, so a seeded freighter never takes its turn while a spec runs. */
const NEVER = 1_000_000;

const contract = (id: string, who: string, remainingSeconds: number): Contract => ({
  id,
  kind: 'passenger',
  distanceTier: 'local',
  deadlineBucket: 'session',
  passengerName: who,
  originSystemId: 'sol',
  destinationSystemId: N1,
  hopCount: 1,
  timeLimitSeconds: 7200,
  bidCredits: 100,
  depositCredits: 20,
  acceptedAtElapsedSeconds: 0,
  remainingSeconds,
});

const freighter = (id: string, nodeId: string, hijacked: boolean): Freighter => {
  const awayPortId = nodeId === 'sol' ? N1 : 'sol';
  return {
    id,
    name: `Freighter ${id}`,
    archetype: 'arbitrage',
    seqId: 1,
    homePortId: nodeId,
    awayPortId,
    symbol: 'Fe',
    dummyAccountLabel: 'ACCT-ABC-904',
    batchQty: 5,
    hijacked,
    status: 'ACTIVE',
    settlement: 'dummy',
    memory: {},
    route: [nodeId, awayPortId],
    nodeId,
    leg: null,
    cargo: null,
    nextTurnAtSeconds: NEVER,
    turnsRun: 0,
  };
};

/**
 * A star system hub at Sol that carries every kind of map badge: two deliveries due at the first
 * neighbour (one urgent), a colony on a Sol body, a hacked bot docked at that neighbour, and an
 * unhacked freighter drifting at Sol with the ship.
 */
export function badgeSeed(): GameState {
  return baseSeed({
    gamePhase: 'STAR_SYSTEM_HUB',
    scannedSystemIds: ['sol'],
    activeContracts: [contract('c1', 'Ada Okafor', 400), contract('c2', 'Bo Lindqvist', 5000)],
    colonies: [
      {
        bodyId: SOL_BODY.id,
        profitSharePct: 5,
        establishedAtElapsedSeconds: 0,
        totalProfitCr: 840,
      },
    ],
    hackBots: [freighter('mine', N1, true), freighter('drifting', 'sol', false)],
  });
}
