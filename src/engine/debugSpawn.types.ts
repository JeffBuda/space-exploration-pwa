import type { ProbeDirection, ProbeTierId } from './probe.types';

/** What a tester makes on purpose. Every payload is checked again by the reducer, which refuses anything it cannot place. */
export type DebugSpawnPayload =
  | { readonly kind: 'colony'; readonly bodyId: string; readonly profitSharePct?: number }
  | {
      readonly kind: 'freighter';
      readonly homePortId: string;
      readonly awayPortId?: string;
      readonly hacked: boolean;
    }
  | {
      readonly kind: 'probe';
      readonly systemId: string;
      readonly tierId: ProbeTierId;
      readonly direction: ProbeDirection;
    }
  | { readonly kind: 'probe_hold'; readonly tierId: ProbeTierId; readonly count: number }
  | { readonly kind: 'pirate'; readonly edgeId: string };

/** What a tester takes away: a freighter, a launched probe, or the pirate on a lane. A colony goes through `REMOVE_COLONY`. */
export type DebugRemovePayload =
  | { readonly kind: 'freighter'; readonly id: string }
  | { readonly kind: 'probe'; readonly id: string }
  | { readonly kind: 'pirate'; readonly edgeId: string };
