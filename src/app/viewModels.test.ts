import { describe, expect, it } from 'vitest';
import type { LogEntry as LogEntryRecord } from '@/lib/logStorage';
import { PLAIN_LOG_NAMES } from '@/components/layout/drawer/logFormat';
import { buildLogEntries } from './viewModels';

describe('buildLogEntries', () => {
  it('formats legacy probe entries and isolates a throwing entry without crashing the log', () => {
    const entries: LogEntryRecord[] = [
      {
        seq: 1,
        timestampMs: 1000,
        action: { type: 'BUY_PROBE', payload: { tierId: 'recon' } },
        fromPhase: 'SPACEPORT_MARKET',
        toPhase: 'SPACEPORT_MARKET',
        stateDiff: {},
      },
      {
        seq: 2,
        timestampMs: 2000,
        action: { type: 'ENTER_SPACEPORT' },
        fromPhase: 'STAR_SYSTEM_HUB',
        toPhase: 'SPACEPORT_WELCOME',
        stateDiff: {},
        context: { locationId: 'boom', selectedBodyId: null, hopFromId: null, hopToId: null },
      },
      {
        seq: 3,
        timestampMs: 3000,
        action: { type: 'LAUNCH_PROBE', payload: { tierId: 'survey', direction: 'NE' } },
        fromPhase: 'STAR_SYSTEM_HUB',
        toPhase: 'STAR_SYSTEM_HUB',
        stateDiff: {},
      },
    ];

    const names = {
      ...PLAIN_LOG_NAMES,
      system: (id: string) => {
        if (id === 'boom') throw new Error('corrupted system id');
        return id;
      },
    };

    const rows = buildLogEntries(entries, names);
    expect(rows.map((r) => r.message)).toEqual([
      'Bought Recon Probe Mk I (45 CR)',
      'Launched Recon Probe Mk II toward NE',
    ]);
  });
});
