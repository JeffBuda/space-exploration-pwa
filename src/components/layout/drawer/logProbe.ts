/** Probe Log lines. Every line names its probe and carries that name as a subcategory. */
import { formatProbeDiscovery, formatProbeLaunch, formatProbeNotice } from '@/lib/probeView';
import { isRecord } from '@/lib/records';
import type { RetiredProbeNotice } from '@/engine/probe.types';
import { addedIds, made, num, str, type DescribedEntry } from './logMessageParts';
import type { LogNames, RawLogEntry } from './logTypes';

type Payload = Record<string, unknown>;
interface StateDiffValue {
  readonly prev: unknown;
  readonly next: unknown;
}
type ProbeDiffSide = StateDiffValue | undefined;

interface ProbeStub {
  readonly id: string;
  readonly label: string;
  readonly discovered: number;
}

function stubOf(value: unknown): ProbeStub | null {
  if (!isRecord(value) || typeof value.id !== 'string') return null;
  const label =
    typeof value.name === 'string'
      ? value.name
      : typeof value.seqId === 'number'
        ? `Probe ${String(value.seqId)}`
        : value.id;
  return { id: value.id, label, discovered: num(value.discoveredCount) };
}

function stubsOf(value: unknown): ProbeStub[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const stub = stubOf(item);
    return stub ? [stub] : [];
  });
}

/** Probes in the `activeProbes` diff that were not there before: the ones this action launched. */
function launchedProbes(diff: ProbeDiffSide): ProbeStub[] {
  const before = new Set(stubsOf(diff?.prev).map((stub) => stub.id));
  return stubsOf(diff?.next).filter((stub) => !before.has(stub.id));
}

/** Probes whose discovered-system count grew in this diff. */
function chartingProbes(diff: ProbeDiffSide): ProbeStub[] {
  const before = new Map(stubsOf(diff?.prev).map((stub) => [stub.id, stub.discovered]));
  return stubsOf(diff?.next).filter((stub) => stub.discovered > (before.get(stub.id) ?? 0));
}

const tagsOf = (labels: readonly string[]): readonly string[] | undefined =>
  labels.length > 0 ? labels : undefined;

export function describeProbeLaunch(entry: RawLogEntry, p: Payload): DescribedEntry {
  const launched = launchedProbes(entry.stateDiff?.activeProbes).at(0);
  const message = formatProbeLaunch(str(p.tierId), str(p.direction), launched?.label);
  return made('probe', message, tagsOf(launched ? [launched.label] : []));
}

/** The probe a script or step action names: its explorer name when the shell can resolve one. */
function namedProbe(names: LogNames, p: Payload): string | undefined {
  return names.probe?.(str(p.probeId));
}

export function describeProbeScript(_entry: RawLogEntry, p: Payload, names: LogNames) {
  const label = namedProbe(names, p);
  const script = str(p.scriptName) || 'script';
  const who = label ?? `probe ${str(p.probeId) || 'probe'}`;
  return made('probe', `Updated ${who} script: ${script}`, tagsOf(label ? [label] : []));
}

export function describeProbeClearFault(_entry: RawLogEntry, p: Payload, names: LogNames) {
  const label = namedProbe(names, p);
  const who = label ?? `probe ${str(p.probeId) || 'probe'}`;
  return made('probe', `Cleared fault on ${who}`, tagsOf(label ? [label] : []));
}

function faultText(fault: Record<string, unknown>): string {
  const kind = typeof fault.kind === 'string' ? fault.kind : 'Fault';
  const line = typeof fault.line === 'number' ? fault.line : 1;
  const message = typeof fault.message === 'string' ? fault.message : '';
  return `${kind} at line ${String(line)} — ${message}`;
}

function logMessages(logs: unknown[]): string[] {
  return logs
    .map((item) => (isRecord(item) && typeof item.message === 'string' ? item.message : ''))
    .filter((text) => text !== '');
}

export function describeProbeStep(
  _entry: RawLogEntry,
  p: Payload,
  names: LogNames
): DescribedEntry | null {
  const label = namedProbe(names, p);
  const who = label ?? `Probe ${str(p.probeId) || 'probe'}`;
  const tags = tagsOf(label ? [label] : []);
  if (isRecord(p.fault)) return made('probe', `${who} faulted: ${faultText(p.fault)}`, tags);
  const messages = Array.isArray(p.logs) ? logMessages(p.logs) : [];
  return messages.length > 0 ? made('probe', `${who}: ${messages.join(' | ')}`, tags) : null;
}

/** A probe lost contact, or probes newly charted systems while the ship stayed put. */
export function describeProbeMilestone(entry: RawLogEntry): DescribedEntry | null {
  const diff = entry.stateDiff;
  if (!diff) return null;
  const notice = diff.latestRetiredProbeNotice?.next;
  if (isRecord(notice)) {
    const lost = notice as unknown as RetiredProbeNotice;
    return made('probe', formatProbeNotice(lost), tagsOf(lost.name ? [lost.name] : []));
  }
  const shipMoved = 'currentLocationId' in diff || entry.fromPhase !== entry.toPhase;
  const charted = addedIds(diff.revealedNodeIds).length;
  if (charted === 0 || shipMoved) return null;
  const labels = chartingProbes(diff.activeProbes).map((stub) => stub.label);
  return made(
    'probe',
    formatProbeDiscovery(charted, labels.join(' & ') || undefined),
    tagsOf(labels)
  );
}

/** The explorer names that appear in `entries`, in natural order (Aldrin-2 before Aldrin-10). */
export function probeSubcategoriesOf(
  entries: readonly { readonly subcategories?: readonly string[] }[]
): string[] {
  const names = new Set(entries.flatMap((entry) => entry.subcategories ?? []));
  return [...names].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}
