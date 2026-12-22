/** Time-driven Log lines: read from the state diff and context snapshot of TICK-style entries. */
import { formatProbeDiscovery, formatProbeNotice, type ProbeNoticeLike } from '@/lib/probeView';
import { isRecord } from '@/lib/records';
import { traitsOfPhaseId } from '@/engine/phaseTraits';
import {
  addedIds,
  bodyName,
  cargoDeltas,
  describeUnits,
  made,
  num,
  str,
  toContractLike,
  type DescribedEntry,
} from './logMessageParts';
import { describeGameEntered, describeGameResumed } from './logMinigame';
import type { LogNames, RawLogEntry } from './logTypes';

function toProbeNoticeLike(value: unknown): ProbeNoticeLike | null {
  if (!isRecord(value)) return null;
  return {
    tierId: str(value.tierId),
    direction: str(value.direction),
    lastSystemName: str(value.lastSystemName),
    systemsRevealedCount: num(value.systemsRevealedCount),
    bodiesScannedCount:
      typeof value.bodiesScannedCount === 'number' ? value.bodiesScannedCount : undefined,
    elementsCatalogedCount:
      typeof value.elementsCatalogedCount === 'number' ? value.elementsCatalogedCount : undefined,
  };
}

function describeProbeMilestone(entry: RawLogEntry): DescribedEntry | null {
  const diff = entry.stateDiff;
  if (!diff) return null;
  const notice = toProbeNoticeLike(diff.latestRetiredProbeNotice?.next);
  if (notice) return made('probe', formatProbeNotice(notice));
  const shipMoved = 'currentLocationId' in diff || entry.fromPhase !== entry.toPhase;
  const charted = addedIds(diff.revealedNodeIds).length;
  return charted > 0 && !shipMoved ? made('probe', formatProbeDiscovery(charted)) : null;
}

function stringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

function describeLaneMarked(entry: RawLogEntry, names: LogNames): DescribedEntry | null {
  // An ambush already has its own line (the phase change); this is for probe reports.
  if (entry.fromPhase !== entry.toPhase) return null;
  const diff = entry.stateDiff?.knownPirateEdgeIds;
  const before = stringList(diff?.prev);
  const marked = stringList(diff?.next).find((id) => !before.includes(id));
  if (!marked) return null;
  return made('pirates', `Pirates marked on lane ${names.lane(marked)}`);
}

function describeContractExpiry(entry: RawLogEntry, names: LogNames): DescribedEntry | null {
  const diff = entry.stateDiff?.recentExpiredContracts;
  if (!diff || !Array.isArray(diff.next)) return null;
  const before = Array.isArray(diff.prev) ? diff.prev.map(toContractLike) : [];
  const added = diff.next
    .map(toContractLike)
    .find((n) => n.id !== undefined && !before.some((p) => p.id === n.id));
  if (!added) return null;
  const route = `${names.system(str(added.originSystemId))} → ${names.system(str(added.destinationSystemId))}`;
  return made('contracts', `Contract expired: ${added.title ?? 'delivery'}, ${route}`);
}

function describeArrival(entry: RawLogEntry, names: LogNames): DescribedEntry | null {
  const { context, fromPhase, toPhase } = entry;
  if (!context || fromPhase === toPhase) return null;
  const intoSystem = toPhase === 'STAR_SYSTEM_HUB' || toPhase === 'SPACEPORT_WELCOME';
  const byTravel =
    traitsOfPhaseId(fromPhase)?.inTransitFamily === true || toPhase === 'STAR_SYSTEM_HUB';
  if (!intoSystem || !byTravel) return null;
  return made('travel', `Arrived at System ${names.system(context.locationId)}`);
}

/** A game began: from a body it is a landing run, from the lane an ambush. */
function describeMinigameEntered(
  entry: RawLogEntry,
  names: LogNames,
  dest: string
): DescribedEntry {
  return describeGameEntered(entry, names, dest) ?? made('system', 'A minigame began');
}

function describePhaseMilestone(entry: RawLogEntry, names: LogNames): DescribedEntry | null {
  const { context, fromPhase, toPhase } = entry;
  if (fromPhase === toPhase) return null;
  const dest = context?.hopToId ? names.system(context.hopToId) : 'its destination';
  switch (toPhase) {
    case 'MINIGAME':
      return describeMinigameEntered(entry, names, dest);
    case 'PIRATE_LOSS':
      return made('pirates', 'The pirates overpowered you');
    case 'IN_TRANSIT':
      return fromPhase === 'MINIGAME' ? (describeGameResumed(entry, names, dest) ?? null) : null;
    case 'LANDED_MINING':
      return made('exploration', `Landed on ${bodyName(entry, names)}`);
    default:
      return null;
  }
}

function describeScanComplete(entry: RawLogEntry, names: LogNames): DescribedEntry | null {
  const [bodyId] = addedIds(entry.stateDiff?.scannedBodyIds);
  return bodyId ? made('exploration', `Scan complete: ${names.body(bodyId)}`) : null;
}

function describeMined(entry: RawLogEntry, names: LogNames): DescribedEntry | null {
  const mined = describeUnits(cargoDeltas(entry.stateDiff), 1);
  if (!mined) return null;
  const discovery = addedIds(entry.stateDiff?.discoveredElementIds).length > 0;
  return made(
    'mining',
    `Mined ${mined} on ${bodyName(entry, names)}${discovery ? ' · new codex entry' : ''}`
  );
}

export function describeFromDiff(entry: RawLogEntry, names: LogNames): DescribedEntry | null {
  return (
    describeLaneMarked(entry, names) ??
    describeProbeMilestone(entry) ??
    describeContractExpiry(entry, names) ??
    describeArrival(entry, names) ??
    describePhaseMilestone(entry, names) ??
    describeScanComplete(entry, names) ??
    describeMined(entry, names)
  );
}
