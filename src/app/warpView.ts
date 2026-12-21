import type { GameState } from '@/engine/gameStateMachine.types';
import { formatClock } from '@/lib/game';

export interface WarpView {
  /** `2:57`. */
  readonly arrivesIn: string;
  /** Wall-clock arrival time in the player's locale, e.g. `7:42 PM`. */
  readonly arrivalClock: string;
}

/** Display-only warp numbers; `nowMs` is injected so the arrival clock stays testable. */
export function buildWarpView(state: GameState, nowMs: number): WarpView {
  const remaining = state.activeHop?.remainingSeconds ?? 0;
  const arrival = new Date(nowMs + remaining * 1000);
  return {
    arrivesIn: formatClock(remaining),
    arrivalClock: arrival.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }),
  };
}
