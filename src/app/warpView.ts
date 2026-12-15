import { lookup } from '@/lib/records';
import type { CelestialBody, GameState } from '@/engine/gameStateMachine.types';
import { contractOrderLabel } from '@/lib/contractView';
import { formatClock, getElementBySymbol } from '@/lib/game';
import { formatWholeNumber } from '@/lib/formatNumber';
import type { WaitCard } from '@/components/screens/StarTravelScreen';

export interface WarpView {
  /** `2:57`. */
  readonly arrivesIn: string;
  /** Wall-clock arrival time in the player's locale, e.g. `7:42 PM`. */
  readonly arrivalClock: string;
  readonly progress: number;
  readonly waitCards: readonly WaitCard[];
}

function contractCards(state: GameState, toNodeId: string): WaitCard[] {
  return state.activeContracts
    .filter((contract) => contract.destinationSystemId === toNodeId)
    .map((contract) => ({
      id: contract.id,
      title: `Deliver: ${contractOrderLabel(contract)}`,
      detail: `Pays ${formatWholeNumber(contract.bidCredits)} CR on arrival`,
    }));
}

function countLabel(count: number, noun: string): string {
  return `${formatWholeNumber(count)} ${noun}${count === 1 ? '' : 's'}`;
}

/** Element names found on the destination's scanned bodies; unscanned bodies stay hidden. */
function scannedMinerals(state: GameState, bodies: readonly CelestialBody[]): string[] {
  const symbols = new Set(
    bodies
      .filter((body) => state.scannedBodyIds.includes(body.id))
      .flatMap((body) => body.minableElements)
  );
  return [...symbols]
    .map((symbol) => getElementBySymbol(symbol)?.name ?? symbol)
    .sort((a, b) => a.localeCompare(b));
}

/**
 * Destination details. The card appears once the system is on the player's map (fog of war);
 * until the system itself is scanned it shows only "???".
 */
function systemCard(state: GameState, toNodeId: string): WaitCard[] {
  const node = lookup(state.universeNodes, toNodeId);
  if (!node || !state.revealedNodeIds.includes(toNodeId)) return [];
  const title = `${node.name} Details`;
  if (!state.scannedSystemIds.includes(toNodeId)) {
    return [{ id: 'system', title, detail: '???' }];
  }
  const bodies = state.universeBodies[toNodeId] ?? [];
  const planets = bodies.filter((body) => body.kind === 'planet').length;
  const moons = bodies.filter((body) => body.kind === 'moon').length;
  const minerals = scannedMinerals(state, bodies);
  const noMinerals = minerals.length === 0 ? ' · no minerals identified yet' : '';
  return [
    {
      id: 'system',
      title,
      detail: `${countLabel(planets, 'planet')} · ${countLabel(moons, 'moon')}${noMinerals}`,
      chips: minerals,
    },
  ];
}

/** Display-only warp numbers; `nowMs` is injected so the arrival clock stays testable. */
export function buildWarpView(
  state: GameState,
  nowMs: number,
  legDurationSeconds: number
): WarpView {
  const hop = state.activeHop;
  const remaining = hop?.remainingSeconds ?? 0;
  const arrival = new Date(nowMs + remaining * 1000);
  return {
    arrivesIn: formatClock(remaining),
    arrivalClock: arrival.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }),
    progress:
      legDurationSeconds > 0 ? ((legDurationSeconds - remaining) / legDurationSeconds) * 100 : 0,
    waitCards: hop
      ? [...contractCards(state, hop.toNodeId), ...systemCard(state, hop.toNodeId)]
      : [],
  };
}
