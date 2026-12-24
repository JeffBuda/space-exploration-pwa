import type { SectorBackdrop } from '@/engine/sectorBackdrop';

export type { BackdropSpeck, SkyTint } from '@/engine/sectorBackdrop';

/** What the player knows about one element on a body or at a port. */
export type ElementKnowledge = 'held' | 'discovered' | 'undiscovered';

export interface MapElementReadout {
  readonly symbol: string;
  readonly knowledge: ElementKnowledge;
}

export interface MapPortElementReadout extends MapElementReadout {
  /** What the port pays per unit, in credits. */
  readonly bid: number;
}

/** Most elements one map readout lists; the rest collapse into an ellipsis. */
export const MAP_READOUT_MAX_ELEMENTS = 6;

/** A mining colony on a body: still being built, or active and paying its profit share. */
export interface MapBodyColony {
  readonly state: 'building' | 'active';
  /** Profit share in percent: the tier earned so far while building, the locked-in tier once active. */
  readonly pct: number;
}

export interface MapBodyDetail {
  readonly id: string;
  readonly name: string;
  readonly kind: 'planet' | 'moon';
  readonly parentBodyId: string | null;
  /** Safety is only known once the body has been scanned. */
  readonly scanned: boolean;
  readonly unsafe: boolean;
  readonly elements: readonly MapElementReadout[];
  /** null when nothing has been settled on the body. */
  readonly colony: MapBodyColony | null;
}

export interface MapPortDetail {
  readonly elements: readonly MapPortElementReadout[];
  /** Known elements beyond `MAP_READOUT_MAX_ELEMENTS`. */
  readonly hiddenCount: number;
}

/** One scanned system: the bodies it expands into, and its port stock when it has one. */
export interface MapSystemDetail {
  readonly systemId: string;
  readonly bodies: readonly MapBodyDetail[];
  /** False when no body has anything to mine. */
  readonly hasMineable: boolean;
  readonly port: MapPortDetail | null;
}

/** Everything the zoom tiers need beyond nodes and lanes. Unscanned systems have no entry. */
export interface StarMapDetail {
  readonly originalSeed: string;
  readonly backdrop: SectorBackdrop;
  readonly systems: Readonly<Record<string, MapSystemDetail>>;
  /** Lanes on the shortest path to an active contract's destination. */
  readonly contractEdgeIds: readonly string[];
}
