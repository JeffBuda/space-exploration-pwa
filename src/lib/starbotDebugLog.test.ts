import { beforeEach, describe, expect, it } from 'vitest';
import { appendDebugLog, clearDebugLog, clearDebugLogLabel, getDebugLog } from './debugLog';
import type { StarbotAuditEntry } from './copilotTypes';
import {
  appendStarbotAuditEntries,
  formatStarbotAuditEntry,
  STARBOT_DEBUG_LABEL,
} from './starbotDebugLog';

const ERROR_ENTRY: StarbotAuditEntry = {
  inputText: 'scan Ghost',
  commandKind: null,
  engineActions: [],
  error: 'Unknown or unrevealed target "Ghost".',
  readOnly: false,
  selectedIntentId: 'scan_current_area',
  selectionPath: 'classifier',
  score: 40,
  resolvedVia: 'exact',
};

const OK_ENTRY: StarbotAuditEntry = {
  inputText: 'status',
  commandKind: 'status',
  engineActions: [],
  error: null,
  readOnly: true,
  selectedIntentId: 'check_status',
  selectionPath: 'pre_parser',
  score: null,
  resolvedVia: 'exact',
};

describe('formatStarbotAuditEntry', () => {
  it('shows the typed text, the error, and the telemetry', () => {
    expect(formatStarbotAuditEntry(ERROR_ENTRY)).toBe(
      '"scan Ghost" -> ERROR Unknown or unrevealed target "Ghost". ' +
        '[intent=scan_current_area path=classifier score=40 via=exact]'
    );
  });

  it('shows the mapped command for a clean read', () => {
    expect(formatStarbotAuditEntry(OK_ENTRY)).toBe(
      '"status" -> status (read-only) [intent=check_status path=pre_parser score=- via=exact]'
    );
  });

  it('shows the engine actions for a mapped change', () => {
    const line = formatStarbotAuditEntry({
      ...OK_ENTRY,
      inputText: 'warp',
      commandKind: 'warp',
      engineActions: [
        { type: 'ENGAGE_WARP', payload: { firstLegEnergyCost: 1, firstLegSeconds: 1 } },
      ],
      readOnly: false,
    });
    expect(line).toContain('warp actions=[{"type":"ENGAGE_WARP"');
  });
});

describe('appendStarbotAuditEntries', () => {
  beforeEach(() => clearDebugLog());

  it('appends one StarBot-labelled line per entry', () => {
    appendStarbotAuditEntries([ERROR_ENTRY, OK_ENTRY]);
    const log = getDebugLog();
    expect(log.map((entry) => entry.label)).toEqual([STARBOT_DEBUG_LABEL, STARBOT_DEBUG_LABEL]);
    expect(log[0].text).toContain('Unknown or unrevealed target "Ghost"');
  });

  it('tolerates a step without entries', () => {
    appendStarbotAuditEntries(undefined);
    expect(getDebugLog()).toEqual([]);
  });

  it('clearDebugLogLabel drops only that subtype', () => {
    appendDebugLog('voice-api', 's1 start requested', undefined, 'voice');
    appendStarbotAuditEntries([OK_ENTRY]);
    clearDebugLogLabel(STARBOT_DEBUG_LABEL);
    expect(getDebugLog().map((entry) => entry.label)).toEqual(['voice-api']);
  });
});
