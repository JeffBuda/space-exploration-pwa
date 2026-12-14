/**
 * The StarBot subtype of the Debug log (Comms > Log > StarBot): one line per clause the
 * player submitted, naming the text they typed, the engine command it mapped to (or the
 * error), and the classifier telemetry that picked the intent. Entries live in the shared
 * Debug log store under this label, so they share its bounds, copy and clear behaviour.
 */
import { appendDebugLog } from './debugLog';
import type { StarbotAuditEntry } from './copilotTypes';

export const STARBOT_DEBUG_LABEL = 'StarBot';

const MAX_ACTION_TEXT = 300;

function actionText(entry: StarbotAuditEntry): string {
  if (entry.engineActions.length === 0) return '';
  const json = JSON.stringify(entry.engineActions);
  const shown = json.length > MAX_ACTION_TEXT ? `${json.slice(0, MAX_ACTION_TEXT)}…` : json;
  return ` actions=${shown}`;
}

function telemetryText(entry: StarbotAuditEntry): string {
  const intent = entry.selectedIntentId ?? '-';
  const path = entry.selectionPath ?? '-';
  const score = entry.score === null ? '-' : String(entry.score);
  const via = entry.resolvedVia ?? '-';
  return ` [intent=${intent} path=${path} score=${score} via=${via}]`;
}

/** One audit entry as a single Debug log line. */
export function formatStarbotAuditEntry(entry: StarbotAuditEntry): string {
  const outcome =
    entry.error !== null
      ? `ERROR ${entry.error}`
      : `${entry.commandKind ?? '(no command)'}${entry.readOnly ? ' (read-only)' : ''}${actionText(entry)}`;
  return `"${entry.inputText}" -> ${outcome}${telemetryText(entry)}`;
}

/** Append audit entries from a session step to the Debug log under the StarBot label. */
export function appendStarbotAuditEntries(entries: readonly StarbotAuditEntry[] | undefined): void {
  for (const entry of entries ?? []) {
    appendDebugLog(STARBOT_DEBUG_LABEL, formatStarbotAuditEntry(entry), undefined, 'starbot');
  }
}
