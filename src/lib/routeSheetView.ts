export type RouteSafetyTone = 'success' | 'caution' | 'danger';

/** Everything the route sheet prints, already worded: the component only lays it out. */
export interface RouteSheetView {
  readonly destination: string;
  readonly hops: number;
  readonly energyCost: number;
  readonly duration: string;
  /** Energy left on arrival, or null when the route is unaffordable. */
  readonly arriveWith: number | null;
  readonly safety: { readonly tone: RouteSafetyTone; readonly label: string };
  /** What an ambush would take, worded for the lanes' certainty; null on a clear route. */
  readonly stakes: string | null;
  /** False outside a star system's hub, where the sheet offers no Begin Transit. */
  readonly warpAvailable: boolean;
  readonly blockedReason: string | null;
}
