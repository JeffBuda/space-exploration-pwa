/**
 * Probe questions for the Ship Co-Pilot: "Probe status", "Status of probe 2", "What has probe 2
 * found?", "Where has probe 2 been?", "How much fuel does probe 2 have left?". This module only
 * reads the question; `copilotProbePlanner` decides the answer against the probes in flight. Every
 * result is read-only, never a launch. A clause that is not one of these questions returns null,
 * so the ordinary parser decides ("probe recon NE" still launches). Pure.
 */
import { groupOrNull, questionText } from './copilotQuestionText';
import type { CopilotCommand, ProbeAspect } from './copilotTypes';

/** A probe named by its number ("probe 2"), or as "this probe" with its one capture group empty. */
const REF = '(?:probe (\\d+)|(?:this|the|that) probe)';

const SUMMARY = /^(?:probe status|probe report|status of (?:my )?probes)$/;

const QUESTIONS: readonly { readonly aspect: ProbeAspect; readonly pattern: RegExp }[] = [
  { aspect: 'status', pattern: new RegExp(`^(?:what(?:'s| is) the )?status of ${REF}$`) },
  { aspect: 'status', pattern: /^probe (\d+) status$/ },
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

/** The probe question a clause asks, or null when the clause is not one. Pure. */
export function resolveProbeQuestion(clause: string): ProbeQuestion | null {
  const text = questionText(clause);
  if (SUMMARY.test(text)) return { command: { kind: 'probes' }, note: null };
  for (const { aspect, pattern } of QUESTIONS) {
    const match = pattern.exec(text);
    if (!match) continue;
    const named = groupOrNull(match);
    return {
      command: { kind: 'probe_detail', index: named === null ? null : Number(named), aspect },
      note: null,
    };
  }
  return null;
}
