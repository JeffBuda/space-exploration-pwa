/** The probe commands of the Ship Co-Pilot: a drill-down into one probe, and lists of probes. */

/** The part of one probe, flying or lost, the player asks about. */
export type ProbeAspect =
  'status' | 'findings' | 'route' | 'range' | 'catalog' | 'fault' | 'where' | 'logs' | 'launch';

/**
 * Read-only drill-down into one probe. `index` is 1-based in flight order (the order of
 * `GameState.activeProbes`, the numbers the probe summary shows); `probeId` matches a probe's
 * string id (e.g. `probe-1`); `probeName` is a spoken explorer name as a lower-case key
 * (`magellan-1`, or bare `magellan`) that matches flying and lost probes. All three absent is
 * "this probe", which the planner resolves against the probes in flight.
 */
export interface ProbeDetailCommand {
  readonly kind: 'probe_detail';
  readonly index: number | null;
  readonly probeId?: string;
  readonly probeName?: string;
  readonly aspect: ProbeAspect;
}

/** Which probes a list shows: every one, the ones still out, or one state. */
export type ProbeListFilter = 'all' | 'active' | 'flying' | 'faulted' | 'lost';

/** Read-only list of probes by state, or of the probes that cataloged one element. */
export interface ProbeListCommand {
  readonly kind: 'probe_list';
  readonly filter: ProbeListFilter;
  readonly elementNumber?: number;
}
