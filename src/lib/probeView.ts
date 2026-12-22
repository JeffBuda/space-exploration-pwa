/**
 * View-model helpers for unmanned probes: labels, report wording, and the
 * map-marker projection. Pure functions over engine state, shared by the app
 * shell, the Captain's Log and the Storybook demos so every surface words a
 * probe event identically.
 */
import { formatWholeNumber } from './formatNumber';
import { lookup } from '@/lib/records';
import type { GameDispatch, GameState } from '@/engine/gameStateMachine.types';
import {
  PROBE_DIRECTIONS,
  PROBE_SPECS,
  PROBE_TIER_IDS,
  getProbeLaunchBlocker,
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

/** Everything the Launch Probe control renders. */
export interface ProbeLaunchView {
  readonly owned: ProbeInventory;
  readonly activeCount: number;
  /** Why this tier + heading cannot launch right now, or null when it can. */
  readonly getLaunchError: (tierId: ProbeTierId, direction: ProbeDirection) => string | null;
  readonly onLaunch: (tierId: ProbeTierId, direction: ProbeDirection) => void;
}

/** A flying probe projected for the star map. */
export interface ProbeMarkerView {
  readonly id: string;
  readonly tierId: ProbeTierId;
  readonly fromNodeId: string;
  readonly toNodeId: string;
  /** 0 → just left `fromNodeId`, 1 → reached `toNodeId`. */
  readonly progressRatio: number;
  /** Light-years of range still left, counting the part of the leg already flown. */
  readonly remainingLY: number;
}

export const PROBE_DIRECTION_OPTIONS: readonly { value: ProbeDirection; label: string }[] =
  PROBE_DIRECTIONS.map((direction) => ({ value: direction, label: direction }));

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

function plural(count: number, singular: string, pluralWord = `${singular}s`): string {
  return count === 1 ? `1 ${singular}` : `${formatWholeNumber(count)} ${pluralWord}`;
}

export interface ProbeNoticeLike {
  readonly tierId: string;
  readonly direction: string;
  readonly lastSystemName: string;
  readonly systemsRevealedCount: number;
  readonly bodiesScannedCount?: number;
  readonly elementsCatalogedCount?: number;
}

/** The help-slot report and the Captain's Log line for a probe that lost contact. */
export function formatProbeNotice(notice: RetiredProbeNotice | ProbeNoticeLike): string {
  const bodies = notice.bodiesScannedCount ?? 0;
  const elements = notice.elementsCatalogedCount ?? 0;
  const extras = [
    ...(bodies > 0 ? [`${plural(bodies, 'body', 'bodies')} scanned`] : []),
    ...(elements > 0 ? [`${plural(elements, 'element')} cataloged`] : []),
  ];
  const suffix = extras.length > 0 ? ` (${extras.join(', ')})` : '';
  return (
    `${probeName(notice.tierId)} (${notice.direction}) lost contact at ` +
    `${notice.lastSystemName} after mapping ${plural(notice.systemsRevealedCount, 'system')}${suffix}.`
  );
}

/** Captain's Log line for a probe-driven discovery milestone. */
export function formatProbeDiscovery(newSystemCount: number): string {
  return `Probe charted ${plural(newSystemCount, 'system')}`;
}

export function formatProbePurchase(tierId: string): string {
  const spec = resolveProbeSpec(tierId);
  if (!spec) return 'Bought Recon Probe';
  return `Bought ${spec.name} (${formatWholeNumber(spec.costCredits)} CR)`;
}

export function formatProbeLaunch(tierId: string, direction: string): string {
  const name = probeName(tierId);
  return direction !== '' ? `Launched ${name} toward ${direction}` : `Launched ${name}`;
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

/** Project active probes to map markers (light-years rounded to 0.1). */
export function buildProbeMarkers(probes: readonly ActiveProbe[]): readonly ProbeMarkerView[] {
  return probes.map((probe) => ({
    id: probe.id,
    tierId: probe.tierId,
    fromNodeId: probe.currentNodeId,
    toNodeId: probe.legToNodeId,
    progressRatio: legProgress(probe),
    remainingLY: rangeLeftLY(probe),
  }));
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
      getLaunchError: (tierId, direction) => getLaunchError(state, tierId, direction),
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
