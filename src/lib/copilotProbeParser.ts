/**
 * Probe questions for the Ship Co-Pilot: "Probe status", "Status of probe 2", "Probe 1 catalog",
 * "Probe 1 fault", "What has probe 2 found?", "Where has probe 2 been?", "How much fuel does
 * probe 2 have left?". Also accepts explicit probe ids (e.g. "probe probe-1 status"). This module
 * only reads the question; `copilotProbePlanner` decides the answer against the probes in flight.
 * Every result is read-only, never a launch. A clause that is not one of these questions returns
 * null, so the ordinary parser decides ("probe recon NE" still launches). Pure.
 */
import { groupOrNull, questionText } from './copilotQuestionText';
import type { CopilotCommand, ProbeAspect, ProbeDetailCommand } from './copilotTypes';

/** A probe named by its 1-based number ("probe 2"), string id ("probe probe-1"), or "this probe". */
const REF = '(?:probe ([a-z0-9_-]+)|(?:this|the|that) probe)';

const SUMMARY = /^(?:probe status|probe report|status of (?:my )?probes)$/;

const QUESTIONS: readonly { readonly aspect: ProbeAspect; readonly pattern: RegExp }[] = [
  { aspect: 'status', pattern: new RegExp(`^(?:what(?:'s| is) the )?status of ${REF}$`) },
  { aspect: 'status', pattern: /^probe ([a-z0-9_-]+) status$/ },
  { aspect: 'catalog', pattern: new RegExp(`^(?:what(?:'s| is) the )?catalog of ${REF}$`) },
  { aspect: 'catalog', pattern: /^probe ([a-z0-9_-]+) catalog$/ },
  {
    aspect: 'fault',
    pattern: new RegExp(`^(?:what(?:'s| is) the )?fault(?:s)? (?:of|on|for) ${REF}$`),
  },
  { aspect: 'fault', pattern: /^probe ([a-z0-9_-]+) fault(?:s)?$/ },
  { aspect: 'fault', pattern: new RegExp(`^is ${REF} faulted$`) },
  { aspect: 'fault', pattern: new RegExp(`^does ${REF} have (?:a )?fault$`) },
  {
    aspect: 'findings',
    pattern: new RegExp(`^what (?:has|did) ${REF} (?:found|find|discover|chart|map|reach)$`),
  },
  { aspect: 'route', pattern: new RegExp(`^where (?:has|did) ${REF} (?:been|go|went)$`) },
  {
    aspect: 'range',
    pattern: new RegExp(`^how much (?:fuel|range) (?:does|has|is) ${REF} (?:have )?left$`),
  },
  { aspect: 'range', pattern: new RegExp(`^how much (?:fuel|range) is left (?:in|on) ${REF}$`) },
];

/** A read-only probe command: the summary, or one flying probe's report. */
export interface ProbeQuestion {
  readonly command: CopilotCommand;
  readonly note: null;
}

function buildDetailCommand(named: string | null, aspect: ProbeAspect): ProbeDetailCommand {
  if (named === null) return { kind: 'probe_detail', index: null, aspect };
  if (/^\d+$/.test(named)) return { kind: 'probe_detail', index: Number(named), aspect };
  return { kind: 'probe_detail', index: null, probeId: named, aspect };
}

/** The probe question a clause asks, or null when the clause is not one. Pure. */
export function resolveProbeQuestion(clause: string): ProbeQuestion | null {
  const text = questionText(clause);
  if (SUMMARY.test(text)) return { command: { kind: 'probes' }, note: null };
  for (const { aspect, pattern } of QUESTIONS) {
    const match = pattern.exec(text);
    if (!match) continue;
    return { command: buildDetailCommand(groupOrNull(match), aspect), note: null };
  }
  return null;
}
