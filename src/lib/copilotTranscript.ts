/**
 * Plain-text export of a Ship Co-Pilot session: one block per message, with the time, the
 * game phase, the location, the parse and the confirmation. Pure.
 */
import type { CopilotMessage, CopilotSession } from './copilotTypes';

// ── Transcript ───────────────────────────────────────────────────────────────

function formatMessage(message: CopilotMessage): string[] {
  const who = message.role === 'user' ? 'USER' : 'CO-PILOT';
  const context = `${message.gamePhase} @ ${message.locationId}`;
  const status = message.confirmation === 'none' ? '' : ` | confirmation: ${message.confirmation}`;
  const header = `[${new Date(message.timestampMs).toISOString()}] ${who} | ${context}${status}`;
  const body = message.text.split('\n').map((line) => `  ${line}`);
  const parsed = message.interpretation ? [`  parsed: ${message.interpretation}`] : [];
  const card = (message.card?.rows ?? []).map((row) => `  - ${row.label}: ${row.value}`);
  return [header, ...body, ...parsed, ...card];
}

/** Plain-text transcript: timestamps, phase, location, raw input, parse, confirmation, reply. */
export function formatCopilotTranscript(
  session: CopilotSession,
  meta: { readonly seed: string; readonly exportedAtMs: number }
): string {
  const head = [
    'Ship Co-Pilot session transcript',
    `Seed: ${meta.seed}`,
    `Exported: ${new Date(meta.exportedAtMs).toISOString()}`,
    `Messages: ${session.messages.length}`,
    '='.repeat(40),
  ];
  return [...head, ...session.messages.flatMap(formatMessage)].join('\n');
}
