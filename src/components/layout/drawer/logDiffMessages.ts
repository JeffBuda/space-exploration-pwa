/** Time-driven Log lines: read from the state diff and context snapshot of TICK-style entries. */
import { formatProbeDiscovery, formatProbeNotice } from '@/lib/probeView';
import type { RetiredProbeNotice } from '@/engine/probe.types';
import {
  addedIds,
  bodyName,
  cargoDeltas,
  describeUnits,
  made,
  str,
  type ContractLike,
  type DescribedEntry,
} from './logMessageParts';
import type { LogNames, RawLogEntry } from './logTypes';

const TRAVEL_ARRIVAL_PHASES: ReadonlySet<string> = new Set([
  'IN_TRANSIT',
  'PIRATE_ENCOUNTER',
  'PIRATE_LOSS',
]);

function describeProbeMilestone(entry: RawLogEntry): DescribedEntry | null {
  const diff = entry.stateDiff;
  if (!diff) return null;
  const notice = diff.latestRetiredProbeNotice?.next as RetiredProbeNotice | null | undefined;
  if (notice) return made('exploration', formatProbeNotice(notice));
  const shipMoved = 'currentLocationId' in diff || entry.fromPhase !== entry.toPhase;
  const charted = addedIds(diff.revealedNodeIds).length;
  return charted > 0 && !shipMoved ? made('exploration', formatProbeDiscovery(charted)) : null;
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
  const before = Array.isArray(diff.prev) ? (diff.prev as ContractLike[]) : [];
  const added = (diff.next as (ContractLike & { expiredAtTick?: number })[]).find(
    (n) => !before.some((p) => p.id === n.id)
  );
  if (!added) return null;
  const route = `${names.system(str(added.originSystemId))} → ${names.system(str(added.destinationSystemId))}`;
  return made('contracts', `Contract expired: ${added.title ?? 'delivery'}, ${route}`);
}

function describeArrival(entry: RawLogEntry, names: LogNames): DescribedEntry | null {
  const { context, fromPhase, toPhase } = entry;
  if (!context || fromPhase === toPhase) return null;
  const intoSystem = toPhase === 'STAR_SYSTEM_HUB' || toPhase === 'SPACEPORT_WELCOME';
  const byTravel = TRAVEL_ARRIVAL_PHASES.has(fromPhase) || toPhase === 'STAR_SYSTEM_HUB';
  if (!intoSystem || !byTravel) return null;
  return made('travel', `Arrived at System ${names.system(context.locationId)}`);
}

function describePhaseMilestone(entry: RawLogEntry, names: LogNames): DescribedEntry | null {
  const { context, fromPhase, toPhase } = entry;
  if (fromPhase === toPhase) return null;
  const dest = context?.hopToId ? names.system(context.hopToId) : 'its destination';
  switch (toPhase) {
    case 'PIRATE_ENCOUNTER':
      return made('pirates', `Pirates intercepted you on the way to ${dest}`);
    case 'PIRATE_LOSS':
      return made('pirates', 'The pirates overpowered you');
    case 'IN_TRANSIT':
      return fromPhase === 'PIRATE_ENCOUNTER'
        ? made('pirates', `Evaded the pirates, resuming the hop to ${dest}`)
        : null;
    case 'LANDED_MINING':
      return made('exploration', `Landed on ${bodyName(entry, names)}`);
    case 'MINING_PROBE_LANDER':
      return made('exploration', `Probe released over ${bodyName(entry, names)}`);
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
