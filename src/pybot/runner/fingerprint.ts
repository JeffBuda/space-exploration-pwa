import { SAVED_COURSE_SLOT_ID } from '@/engine/constants';
import { lookup } from '@/lib/records';
import { sortedBy } from './sort';
import type { PyBotState, RunnerGameState } from './state';

/** Default interval between heartbeat runs when no decision-relevant state changes (PB-022). */
export const HEARTBEAT_SECONDS = 10;

const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
const DJB_OFFSET = 5381;
const LOW_21_MASK = 0x1fffff;
const HIGH_SHIFT = 0x200000;

function compareCodeUnits(a: string, b: string): number {
  if (a < b) return -1;
  return a > b ? 1 : 0;
}

function sortedIds(ids: readonly string[]): readonly string[] {
  return sortedBy(ids, compareCodeUnits);
}

function encodeText(value: string): string {
  return `${value.length}:${value}`;
}

function encodeOptional(value: string | null | undefined): string {
  return value === null || value === undefined ? '-' : `+${encodeText(value)}`;
}

function encodeList(values: readonly string[]): string {
  return `${values.length}[${values.map(encodeText).join(',')}]`;
}

function safeFloor(value: number): string {
  return Number.isFinite(value) ? String(Math.floor(value)) : 'nan';
}

function cargoSignature(cargo: Readonly<Record<string, number>>): string {
  const filtered = Object.entries(cargo).filter(
    (entry: readonly [string, number]) => Number.isFinite(entry[1]) && entry[1] !== 0
  );
  const entries = sortedBy(filtered, (a: readonly [string, number], b: readonly [string, number]) =>
    compareCodeUnits(a[0], b[0])
  );
  return entries
    .map((entry: readonly [string, number]) => `${encodeText(entry[0])}=${entry[1]}`)
    .join(',');
}

function locationSection(state: RunnerGameState): string {
  return [
    encodeText(state.gamePhase),
    encodeText(state.currentLocationId),
    encodeOptional(state.activeHop?.toNodeId),
    encodeOptional(state.selectedBodyId),
    encodeOptional(state.miningElement),
  ].join('|');
}

function resourceSection(state: RunnerGameState): string {
  const savedCourse = lookup(state.routeSlots, SAVED_COURSE_SLOT_ID) ?? [];
  return [
    safeFloor(state.currentEnergy),
    safeFloor(state.credits),
    cargoSignature(state.cargo),
    encodeList(state.activeRoute),
    encodeList(savedCourse),
  ].join('|');
}

function discoverySection(state: RunnerGameState): string {
  return [
    encodeList(sortedIds(state.scannedBodyIds)),
    encodeList(sortedIds(state.scannedSystemIds)),
    String(state.revealedNodeIds.length),
    String(state.probeChartedEdgeIds.length),
  ].join('|');
}

function probeSection(state: RunnerGameState): string {
  const activeProbeIds = sortedIds(state.activeProbes.map((probe) => probe.id));
  return [
    safeFloor(state.probes.recon_mk1),
    safeFloor(state.probes.recon_mk2),
    safeFloor(state.probes.recon_mk3),
    encodeList(activeProbeIds),
    encodeOptional(state.latestRetiredProbeNotice?.id),
  ].join('|');
}

function economySection(state: RunnerGameState): string {
  const contractIds = sortedIds(state.activeContracts.map((contract) => contract.id));
  const loanIds = sortedIds(state.activeLoans.map((loan) => loan.id));
  return [
    encodeList(contractIds),
    String(state.recentExpiredContracts.length),
    encodeList(loanIds),
    String(state.financialAlerts.length),
  ].join('|');
}

function statusSection(state: RunnerGameState): string {
  const active = state.minigames.active;
  const attempt = active === null ? '-' : safeFloor(active.attempt);
  const pendingResult = state.minigames.pendingResult ? '1' : '0';
  const pendingDiscovery = state.lastDiscovery ? '1' : '0';
  return [
    encodeOptional(active?.kind),
    attempt,
    pendingResult,
    pendingDiscovery,
    encodeOptional(state.endGameOutcome?.outcome),
  ].join('|');
}

/** Canonical, separator-safe string of all decision-relevant game state (SPEC.md section 3). */
export function canonicalFingerprintInput(state: RunnerGameState): string {
  return [
    locationSection(state),
    resourceSection(state),
    discoverySection(state),
    probeSection(state),
    economySection(state),
    statusSection(state),
  ].join('#');
}

function hash53(input: string): string {
  const chars = Array.from(input, (_, idx) => input.charCodeAt(idx));
  const fnv = chars.reduce((acc, code) => Math.imul(acc ^ code, FNV_PRIME) >>> 0, FNV_OFFSET);
  const djb = chars.reduce((acc, code) => (Math.imul(acc, 33) ^ code) >>> 0, DJB_OFFSET);
  const combined = fnv * HIGH_SHIFT + (djb & LOW_21_MASK);
  return combined.toString(16).padStart(14, '0');
}

/**
 * Deterministic 53-bit hex fingerprint of the decision-relevant GameState fields (SPEC.md section 3).
 * Excludes continuous clocks, fractional energy, maintenance accumulators, UI toggles and logs.
 */
export function fingerprint(state: RunnerGameState): string {
  return hash53(canonicalFingerprintInput(state));
}

/**
 * Whether PyBot should run right now (SPEC.md section 3, PB-020, PB-021, PB-022, PB-024).
 * Never runs twice at the exact same `elapsedSeconds` value.
 */
export function isRunDue(
  state: RunnerGameState,
  pybot: PyBotState,
  currentFingerprint: string
): boolean {
  if (state.elapsedSeconds === pybot.lastRunAtSeconds) {
    return false;
  }
  return (
    currentFingerprint !== pybot.lastFingerprint ||
    state.elapsedSeconds >= pybot.nextHeartbeatAtSeconds ||
    pybot.offlineSeconds > 0
  );
}
