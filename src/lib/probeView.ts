/**
 * View-model helpers for unmanned probes: labels, report wording, and the
 * map-marker projection. Pure functions over engine state, shared by the app
 * shell, the Captain's Log and the Storybook demos so every surface words a
 * probe event identically.
 */
import { formatWholeNumber } from './formatNumber';
import { lookup } from '@/lib/records';
import type { GameDispatch, GameState } from '@/engine/gameStateMachine.types';
import { probeNameFor } from '@/engine/probeNames';
import {
  PROBE_DIRECTIONS,
  PROBE_SPECS,
  PROBE_TIER_IDS,
  getProbeLaunchBlocker,
  previewProbeBearing,
  type ProbeLaunchBlocker,
} from '@/engine/probeEngine';
import type {
  ActiveProbe,
  ProbeDirection,
  ProbeSpec,
  ProbeTierId,
  RetiredProbeNotice,
} from '@/engine/probe.types';

export { PROBE_DIRECTIONS, PROBE_SPECS, PROBE_TIER_IDS };

/** Owned (not yet launched) probes per tier. */
export type ProbeInventory = Readonly<Record<ProbeTierId, number>>;

/** Everything the Spaceport Market's probe rows render. */
export interface ProbeTradeView {
  readonly credits: number;
  readonly owned: ProbeInventory;
  readonly onBuy: (tierId: ProbeTierId) => void;
}

/** Whether a heading has its own lane, flies the closest other lane, or has no lane at all. */
export interface ProbeBearingPreview {
  readonly kind: 'lane' | 'fallback' | 'none';
  /** The heading the probe would really fly; the requested one unless `kind` is `fallback`. */
  readonly resolved: ProbeDirection;
}

/** Everything the Launch Probe control renders. */
export interface ProbeLaunchView {
  readonly owned: ProbeInventory;
  readonly activeCount: number;
  /** The name the next launched probe will get, e.g. `Aldrin-1`. */
  readonly nextName: string;
  /** Why this tier + heading cannot launch right now, or null when it can. */
  readonly getLaunchError: (tierId: ProbeTierId, direction: ProbeDirection) => string | null;
  /** What a launch toward this heading would do from the ship's system. */
  readonly getBearing: (tierId: ProbeTierId, direction: ProbeDirection) => ProbeBearingPreview;
  readonly onLaunch: (tierId: ProbeTierId, direction: ProbeDirection) => void;
}

/** A flying probe projected for the star map. */
export interface ProbeMarkerView {
  readonly id: string;
  readonly name: string;
  readonly tierId: ProbeTierId;
  readonly faulted: boolean;
  readonly fromNodeId: string;
  readonly toNodeId: string;
  /** 0 → just left `fromNodeId`, 1 → reached `toNodeId`. */
  readonly progressRatio: number;
  /** Light-years of range still left, counting the part of the leg already flown. */
  readonly remainingLY: number;
  /** Real seconds until the probe reaches `toNodeId`. */
  readonly etaSeconds: number;
  readonly systemsCount: number;
  readonly bodiesCount: number;
  readonly elementsCount: number;
}

/**
 * Maps retired pre-Phase-1 probe tier ids (`recon`, `survey`) onto their current specs so
 * historical Captain's Log entries persisted in IndexedDB before the rename still format
 * cleanly instead of throwing during render.
 */
const LEGACY_PROBE_TIER_ALIASES: Readonly<Record<string, ProbeTierId>> = {
  recon: 'recon_mk1',
  survey: 'recon_mk2',
};

function resolveProbeSpec(tierId: unknown): ProbeSpec | undefined {
  if (typeof tierId !== 'string') return undefined;
  const canonical = lookup(LEGACY_PROBE_TIER_ALIASES, tierId) ?? tierId;
  return lookup(PROBE_SPECS, canonical);
}

export function probeName(tierId: string): string {
  return resolveProbeSpec(tierId)?.name ?? 'Recon Probe';
}

export function plural(count: number, singular: string, pluralWord = `${singular}s`): string {
  return count === 1 ? `1 ${singular}` : `${formatWholeNumber(count)} ${pluralWord}`;
}

/** The help-slot report and the Captain's Log line for a probe that lost contact. */
export function formatProbeNotice(notice: RetiredProbeNotice): string {
  const bodies = notice.bodiesScannedCount ?? 0;
  const elements = notice.elementsCatalogedCount ?? 0;
  const extras = [
    ...(bodies > 0 ? [`${plural(bodies, 'body', 'bodies')} scanned`] : []),
    ...(elements > 0 ? [`${plural(elements, 'element')} cataloged`] : []),
  ];
  const suffix = extras.length > 0 ? ` (${extras.join(', ')})` : '';
  const who =
    notice.name === undefined
      ? `${probeName(notice.tierId)} (${notice.direction})`
      : `${notice.name} (${probeName(notice.tierId)}, ${notice.direction})`;
  return (
    `${who} lost contact at ` +
    `${notice.lastSystemName} after mapping ${plural(notice.systemsRevealedCount, 'system')}${suffix}.`
  );
}

/** Captain's Log line for a probe-driven discovery milestone. */
export function formatProbeDiscovery(newSystemCount: number, name?: string): string {
  return `${name ?? 'Probe'} charted ${plural(newSystemCount, 'system')}`;
}

export function formatProbePurchase(tierId: string): string {
  const spec = resolveProbeSpec(tierId);
  if (!spec) return 'Bought Recon Probe';
  return `Bought ${spec.name} (${formatWholeNumber(spec.costCredits)} CR)`;
}

export function formatProbeLaunch(tierId: string, direction: string, name?: string): string {
  const tier = probeName(tierId);
  const who = name === undefined ? tier : `${name} (${tier})`;
  return direction !== '' ? `Launched ${who} toward ${direction}` : `Launched ${who}`;
}

const LAUNCH_ERRORS: Readonly<Record<ProbeLaunchBlocker, (systemName: string) => string>> = {
  no_probe: () => 'No probe of this type. Buy one at a Spaceport.',
  wrong_phase: () => 'Probes cannot launch while the ship is mid-hop.',
  no_lane: (systemName) => `No hyperlane leaves ${systemName} that way. Pick another heading.`,
  out_of_range: () => 'The only lane that way is beyond this probe’s range.',
};

/** Player-facing reason a launch is blocked, or null when it can go. */
export function describeLaunchBlocker(
  blocker: ProbeLaunchBlocker | null,
  systemName: string
): string | null {
  return blocker === null ? null : LAUNCH_ERRORS[blocker](systemName);
}

/** How a launch toward `direction` would fly from the ship's system, for the compass hints. */
export function getBearingPreview(
  state: GameState,
  tierId: ProbeTierId,
  direction: ProbeDirection
): ProbeBearingPreview {
  const bearing = previewProbeBearing(state, tierId, direction);
  if (bearing === null) return { kind: 'none', resolved: direction };
  return {
    kind: bearing.fallbackTriggered ? 'fallback' : 'lane',
    resolved: bearing.resolvedBearing,
  };
}

export function getLaunchError(
  state: GameState,
  tierId: ProbeTierId,
  direction: ProbeDirection
): string | null {
  const systemName =
    lookup(state.universeNodes, state.currentLocationId)?.name ?? state.currentLocationId;
  return describeLaunchBlocker(getProbeLaunchBlocker(state, tierId, direction), systemName);
}

function legProgress(probe: ActiveProbe): number {
  const secondsPerLY =
    resolveProbeSpec(probe.tierId)?.secondsPerLY ?? PROBE_SPECS.recon_mk1.secondsPerLY;
  const total = Math.max(1, Math.round(probe.legDistanceLY * secondsPerLY));
  return Math.min(1, Math.max(0, 1 - probe.legRemainingSeconds / total));
}

/** Light-years of range left, counting the part of the leg in flight already flown (0.1 steps). */
export function rangeLeftLY(probe: ActiveProbe): number {
  const flown = probe.legDistanceLY * legProgress(probe);
  return Math.max(0, Math.round((probe.remainingRangeLY - flown) * 10) / 10);
}

/** The label of a probe: its explorer name, or `Probe 3` for one launched before names. */
export function probeLabel(probe: { readonly name?: string; readonly seqId: number }): string {
  return probe.name ?? `Probe ${String(probe.seqId)}`;
}

const PROBE_ID_SEQ = /^probe-(\d+)-/;

/**
 * Resolves a probe id to its label for the Log: the explorer name of a probe still in the
 * fleet or lost, `Probe N` for any other probe id, and undefined for an id that is no probe's.
 */
export function probeNameResolver(
  state: Pick<GameState, 'activeProbes' | 'lostProbes'>
): (probeId: string) => string | undefined {
  const known = new Map(
    [...state.activeProbes, ...(state.lostProbes ?? [])].map((probe) => [
      probe.id,
      probeLabel(probe),
    ])
  );
  return (probeId) => {
    const seq = PROBE_ID_SEQ.exec(probeId)?.[1];
    return known.get(probeId) ?? (seq === undefined ? undefined : `Probe ${seq}`);
  };
}

/** Project active probes to map markers (light-years rounded to 0.1). */
export function buildProbeMarkers(probes: readonly ActiveProbe[]): readonly ProbeMarkerView[] {
  return probes.map((probe) => ({
    id: probe.id,
    name: probeLabel(probe),
    tierId: probe.tierId,
    faulted: probe.status === 'faulted' || probe.fault !== null,
    fromNodeId: probe.currentNodeId,
    toNodeId: probe.legToNodeId,
    progressRatio: legProgress(probe),
    remainingLY: rangeLeftLY(probe),
    etaSeconds: probe.legRemainingSeconds,
    systemsCount: probe.discoveredCount,
    bodiesCount: probe.bodiesScannedCount,
    elementsCount: probe.elementsCatalogedCount,
  }));
}

/** The one line the Hold tab shows about probes: how many of each class are aboard, and flying. */
export function formatProbeHoldSummary(owned: ProbeInventory, activeCount: number): string {
  const aboard = PROBE_TIER_IDS.map(
    (tierId) => `${PROBE_SPECS[tierId].name.replace('Recon Probe ', '')} ×${String(owned[tierId])}`
  ).join(' · ');
  return `Probes aboard: ${aboard} · ${String(activeCount)} in flight`;
}

/** The probe report the help slot shows until the player dismisses it. */
export interface ProbeReportView {
  readonly message: string;
  readonly onDismiss: () => void;
}

/** Everything the shell hands to probe UI, resolved once per render from engine state. */
export interface ProbesView {
  readonly trade: ProbeTradeView;
  readonly launch: ProbeLaunchView;
  readonly markers: readonly ProbeMarkerView[];
  readonly report: ProbeReportView | null;
}

export function buildProbesView(state: GameState, dispatch: GameDispatch): ProbesView {
  const notice = state.latestRetiredProbeNotice;
  return {
    trade: {
      credits: state.credits,
      owned: state.probes,
      onBuy: (tierId) => dispatch({ type: 'BUY_PROBE', payload: { tierId } }),
    },
    launch: {
      owned: state.probes,
      activeCount: state.activeProbes.length,
      nextName: probeNameFor(state.nextNpcSeqId),
      getLaunchError: (tierId, direction) => getLaunchError(state, tierId, direction),
      getBearing: (tierId, direction) => getBearingPreview(state, tierId, direction),
      onLaunch: (tierId, direction) =>
        dispatch({ type: 'LAUNCH_PROBE', payload: { tierId, direction } }),
    },
    markers: buildProbeMarkers(state.activeProbes),
    report: notice
      ? {
          message: formatProbeNotice(notice),
          onDismiss: () => dispatch({ type: 'DISMISS_PROBE_NOTICE' }),
        }
      : null,
  };
}
