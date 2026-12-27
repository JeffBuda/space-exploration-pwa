/**
 * Which probe a question is about. A probe is named by its explorer name (flying or lost), its
 * string id, or its 1-based flight number; "this probe" is the lone flying probe. A question that
 * names no probe gets the reason instead of a guess. Pure.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import type { ActiveProbe, LostProbe } from '@/engine/probe.types';
import { displayProbeKey, nameMatchesKey } from './copilotProbeRef';
import type { ProbeDetailCommand } from './copilotProbeTypes';
import { probeLabel, probeName } from '@/lib/probeView';

/** A probe still out (numbered in flight order) or one that has lost contact. */
export type ProbeRecord =
  | { readonly kind: 'active'; readonly probe: ActiveProbe; readonly index: number }
  | { readonly kind: 'lost'; readonly probe: LostProbe };

/** The probe a command names, or the reply that explains why none can be named. */
export type ProbePick = { readonly record: ProbeRecord } | { readonly reply: string };

const NONE_FLYING =
  'No probe is flying right now. Buy one at a spaceport, then launch it with "probe recon NE".';

const NAMES_SHOWN = 8;

/** The name a reply uses for a probe: its explorer name, or "Probe 2" for one launched before names. */
export function probeSubject(record: ProbeRecord): string {
  const { probe } = record;
  if (probe.name !== undefined) return probe.name;
  return record.kind === 'active' ? `Probe ${String(record.index)}` : probeLabel(probe);
}

export function isFaulted(probe: ActiveProbe): boolean {
  return probe.status === 'faulted' || probe.fault !== null;
}

function stateWord(record: ProbeRecord): string {
  if (record.kind === 'lost') return 'lost contact';
  return isFaulted(record.probe) ? 'faulted' : 'flying';
}

/** Every probe: the ones out in flight order, then the ones that lost contact (oldest first). */
export function allProbeRecords(state: GameState): readonly ProbeRecord[] {
  return [
    ...state.activeProbes.map((probe, index): ProbeRecord => ({
      kind: 'active',
      probe,
      index: index + 1,
    })),
    ...(state.lostProbes ?? []).map((probe): ProbeRecord => ({ kind: 'lost', probe })),
  ];
}

function describeRecords(records: readonly ProbeRecord[]): string {
  const shown = records
    .slice(0, NAMES_SHOWN)
    .map((record) => `${probeSubject(record)} (${stateWord(record)})`);
  const more = records.length - shown.length;
  return more > 0 ? `${shown.join(', ')} and ${String(more)} more` : shown.join(', ');
}

function pickByName(key: string, state: GameState): ProbePick {
  const matches = allProbeRecords(state).filter((record) => nameMatchesKey(record.probe.name, key));
  const only = matches.at(0);
  if (matches.length === 1 && only) return { record: only };
  const shown = displayProbeKey(key);
  if (only === undefined) {
    const all = allProbeRecords(state);
    const known = all.length > 0 ? ` Your probes: ${describeRecords(all)}.` : '';
    return { reply: `No probe is called ${shown}.${known}` };
  }
  return {
    reply: `Which ${shown}? ${describeRecords(matches)}. Say its full name, for example "status of ${probeSubject(only)}".`,
  };
}

/** "Probes in flight: 1 (Aldrin-1), 2 (Recon Probe Mk II E)": the numbers a question can use. */
function flyingList(state: GameState): string {
  const items = state.activeProbes.map((probe, index) => {
    const kind = `${probeName(probe.tierId)} ${probe.direction}`;
    return `${String(index + 1)} (${probe.name === undefined ? kind : `${probe.name}, ${kind}`})`;
  });
  return `Probes in flight: ${items.join(', ')}`;
}

/** Match a flying probe by string `probeId`, 1-based `index`, or the lone flying probe. */
function pickFlying(
  index: number | null,
  probeId: string | undefined,
  state: GameState
): ProbePick {
  const flying = state.activeProbes;
  if (flying.length === 0) return { reply: NONE_FLYING };
  if (probeId !== undefined) {
    const lower = probeId.toLowerCase();
    const matchIndex = flying.findIndex((probe) => probe.id.toLowerCase() === lower);
    const matched = matchIndex < 0 ? undefined : flying.at(matchIndex);
    if (!matched) {
      return { reply: `There is no probe "${probeId}" in flight. ${flyingList(state)}.` };
    }
    return { record: { kind: 'active', probe: matched, index: matchIndex + 1 } };
  }
  if (index === null && flying.length > 1) {
    return {
      reply: `Which probe? ${flyingList(state)}. Say its name or number, for example "status of probe 1".`,
    };
  }
  const named = index ?? 1;
  const probe = named >= 1 ? flying.at(named - 1) : undefined;
  if (!probe)
    return { reply: `There is no probe ${String(named)} in flight. ${flyingList(state)}.` };
  return { record: { kind: 'active', probe, index: named } };
}

function lostById(state: GameState, probeId: string): LostProbe | undefined {
  const lower = probeId.toLowerCase();
  return (state.lostProbes ?? []).find((probe) => probe.id.toLowerCase() === lower);
}

/** The probe a drill-down command names. */
export function pickProbeRecord(command: ProbeDetailCommand, state: GameState): ProbePick {
  if (command.probeName !== undefined) return pickByName(command.probeName, state);
  const lost = command.probeId === undefined ? undefined : lostById(state, command.probeId);
  if (lost) return { record: { kind: 'lost', probe: lost } };
  return pickFlying(command.index, command.probeId, state);
}
