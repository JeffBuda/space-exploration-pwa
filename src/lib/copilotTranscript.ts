/**
 * Plain-text export of a Ship Co-Pilot session: one block per message with its
 * timestamp and speaker label. Only what the player said and saw — no parse
 * notes, confirmation lifecycle, or internal ids. Pure.
 */
import type { CopilotMessage, CopilotSession } from './copilotTypes';

// ── Transcript ───────────────────────────────────────────────────────────────

function formatMessage(message: CopilotMessage): string[] {
  const who = message.role === 'user' ? 'USER' : 'CO-PILOT';
  const header = `[${new Date(message.timestampMs).toISOString()}] ${who}`;
  const body = message.text.split('\n').map((line) => `  ${line}`);
  const card = (message.card?.rows ?? []).map((row) => `  - ${row.label}: ${row.value}`);
  return [header, ...body, ...card];
}

/** Plain-text transcript: seed header, then timestamped USER / CO-PILOT blocks in order. */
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
