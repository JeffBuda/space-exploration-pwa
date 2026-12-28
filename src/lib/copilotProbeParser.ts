/**
 * Probe questions for the Ship Co-Pilot: "Probe status", "Status of probe 2", "Where is Magellan-1?",
 * "Probe 1 catalog", "Magellan one logs", "Launch facts of Magellan-1", "What has probe 2 found?",
 * "Where has probe 2 been?", "How much fuel does probe 2 have left?". A probe is named by its explorer
 * name (`Magellan-1`, `magellan 1`, `magellan one`, `magellan dash one`, or bare `magellan` when
 * only one probe has it), by its 1-based flight number ("probe 2"), by its string id, or as "this
 * probe". This module only reads the question; `copilotProbePlanner` decides the answer. Every result
 * is read-only, never a launch. A clause that is not one of these questions returns null, so the
 * ordinary parser decides ("probe recon NE" still launches). Pure.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { groupOrNull, questionText } from './copilotQuestionText';
import {
  PROBE_NAME_SOURCE,
  nameMatchesKey,
  parseSpokenProbeName,
  probeNameKey,
} from './copilotProbeRef';
import { resolveProbeListQuestion } from './copilotProbeListParser';
import type { CopilotCommand } from './copilotTypes';
import type { ProbeAspect, ProbeDetailCommand } from './copilotProbeTypes';

/** The probe a question is about: a name, "probe 2" or a probe id, or "this probe". */
const SUBJECT = `(${PROBE_NAME_SOURCE}|probe [a-z0-9_-]+|(?:this|the|that) probe)`;

const SUMMARY = /^(?:probe status|probe report|status of (?:my )?probes)$/;

const QUESTION_TEMPLATES: readonly (readonly [ProbeAspect, string])[] = [
  ['status', "(?:what(?:'s| is) the )?status of {S}"],
  ['status', '{S} status'],
  ['status', 'how is {S}(?: doing)?'],
  ['catalog', "(?:what(?:'s| is) the )?catalog of {S}"],
  ['catalog', '{S} catalog'],
  ['fault', "(?:what(?:'s| is) the )?fault(?:s)? (?:of|on|for) {S}"],
  ['fault', '{S} fault(?:s)?'],
  ['fault', 'is {S} faulted'],
  ['fault', 'does {S} have (?:a )?fault'],
  ['findings', 'what (?:has|did) {S} (?:found|find|discover|chart|map|reach)'],
  ['route', 'where (?:has|did) {S} (?:been|go|went)'],
  ['range', 'how much (?:fuel|range) (?:does|has|is) {S} (?:have )?left'],
  ['range', 'how much (?:fuel|range) is left (?:in|on) {S}'],
  ['where', "where(?:'s| is) {S}(?: now)?"],
  ['where', '(?:find|locate|track) {S}'],
  ['logs', '(?:(?:show|read|get) )?(?:the )?(?:logs?|log lines) (?:of|for|from) {S}'],
  ['logs', '{S} logs?'],
  ['logs', 'what did {S} (?:log|report)'],
  ['launch', 'where was {S} launched(?: from)?'],
  ['launch', 'launch (?:facts|details|info|time) (?:of|for|about) {S}'],
  ['launch', '{S} launch (?:facts|details|info|time)'],
];

const QUESTIONS: readonly { readonly aspect: ProbeAspect; readonly pattern: RegExp }[] =
  QUESTION_TEMPLATES.map(([aspect, template]) => ({
    aspect,
    pattern: new RegExp(`^${template.replace('{S}', SUBJECT)}$`),
  }));

/** A read-only probe command: the summary, one probe's report, or a list of probes. */
export interface ProbeQuestion {
  readonly command: CopilotCommand;
  readonly note: null;
}

function probeNamed(state: GameState, key: string): boolean {
  return [...state.activeProbes, ...(state.lostProbes ?? [])].some((probe) =>
    nameMatchesKey(probe.name, key)
  );
}

function numberedOrById(subject: string, aspect: ProbeAspect): ProbeDetailCommand {
  const named = subject.slice('probe '.length);
  if (/^\d+$/.test(named)) return { kind: 'probe_detail', index: Number(named), aspect };
  return { kind: 'probe_detail', index: null, probeId: named, aspect };
}

/** The command for the probe a question names, or null when a bare word names no probe at all. */
function buildDetailCommand(
  subject: string,
  aspect: ProbeAspect,
  state: GameState
): ProbeDetailCommand | null {
  if (/^(?:this|the|that) probe$/.test(subject))
    return { kind: 'probe_detail', index: null, aspect };
  const spoken = parseSpokenProbeName(subject);
  if (spoken === null) return numberedOrById(subject, aspect);
  const key = probeNameKey(spoken);
  if (spoken.round !== null || probeNamed(state, key)) {
    return { kind: 'probe_detail', index: null, probeName: key, aspect };
  }
  return subject.startsWith('probe ') ? numberedOrById(subject, aspect) : null;
}

/** The probe question a clause asks, or null when the clause is not one. Pure. */
export function resolveProbeQuestion(clause: string, state: GameState): ProbeQuestion | null {
  const text = questionText(clause);
  if (SUMMARY.test(text)) return { command: { kind: 'probes' }, note: null };
  const list = resolveProbeListQuestion(text);
  if (list) return { command: list, note: null };
  for (const { aspect, pattern } of QUESTIONS) {
    const match = pattern.exec(text);
    const subject = match ? groupOrNull(match) : null;
    if (subject === null) continue;
    const command = buildDetailCommand(subject, aspect, state);
    if (command) return { command, note: null };
  }
  return null;
}
