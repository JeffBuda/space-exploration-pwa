import { describe, expect, it } from 'vitest';
import { createLogNames, filteredLogCopyText, formatLogEntry } from './logFormat';
import { probeSubcategoriesOf } from './logProbe';
import type { LogEntry, RawLogEntry } from './logTypes';

const base = { timestampMs: 1, fromPhase: 'STAR_SYSTEM_HUB', toPhase: 'STAR_SYSTEM_HUB' };
const probe = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  seqId: 1,
  discoveredCount: 0,
  ...over,
});
const names = createLogNames({}, {}, undefined, (probeId) =>
  probeId === 'probe-1-recon_mk1-N' ? 'Aldrin-1' : undefined
);
const entry = (over: Partial<RawLogEntry>) =>
  formatLogEntry({ ...base, ...over } as RawLogEntry, names);

describe('probe Log lines name their probe', () => {
  it('names a launched probe from the state diff and tags the line with it', () => {
    const launched = entry({
      action: { type: 'LAUNCH_PROBE', payload: { tierId: 'recon_mk1', direction: 'N' } },
      stateDiff: {
        activeProbes: {
          prev: [probe('probe-0-recon_mk1-E', { name: 'Zheng-1' })],
          next: [
            probe('probe-0-recon_mk1-E', { name: 'Zheng-1' }),
            probe('probe-1-recon_mk1-N', { name: 'Aldrin-1' }),
          ],
        },
      },
    });
    expect(launched).toMatchObject({
      message: 'Launched Aldrin-1 (Recon Probe Mk I) toward N',
      subcategories: ['Aldrin-1'],
    });
  });

  it('keeps the plain wording for a launch with no diff', () => {
    const launched = entry({
      action: { type: 'LAUNCH_PROBE', payload: { tierId: 'recon_mk1', direction: 'N' } },
    });
    expect(launched?.message).toBe('Launched Recon Probe Mk I toward N');
    expect(launched?.subcategories).toBeUndefined();
  });

  it('names the probe a step, script update or fault clear is about', () => {
    const payload = { probeId: 'probe-1-recon_mk1-N' };
    expect(
      entry({ action: { type: 'PROBE_STEP', payload: { ...payload, logs: [{ message: 'hi' }] } } })
    ).toMatchObject({ message: 'Aldrin-1: hi', subcategories: ['Aldrin-1'] });
    expect(
      entry({
        action: {
          type: 'PROBE_STEP',
          payload: { ...payload, fault: { kind: 'ValueError', line: 3, message: 'bad' } },
        },
      })?.message
    ).toBe('Aldrin-1 faulted: ValueError at line 3 — bad');
    expect(
      entry({
        action: { type: 'UPDATE_PROBE_SCRIPT', payload: { ...payload, scriptName: 'Deep' } },
      })?.message
    ).toBe('Updated Aldrin-1 script: Deep');
    expect(entry({ action: { type: 'PROBE_CLEAR_FAULT', payload } })?.message).toBe(
      'Cleared fault on Aldrin-1'
    );
  });

  it('keeps the plain wording for a probe id nothing can name', () => {
    const unknown = entry({
      action: { type: 'PROBE_CLEAR_FAULT', payload: { probeId: 'mystery' } },
    });
    expect(unknown?.message).toBe('Cleared fault on probe mystery');
    expect(unknown?.subcategories).toBeUndefined();
  });

  it('names the probe that lost contact', () => {
    const lost = entry({
      action: { type: 'TICK' },
      stateDiff: {
        latestRetiredProbeNotice: {
          prev: null,
          next: {
            id: 'retired-1',
            name: 'Aldrin-1',
            tierId: 'recon_mk1',
            direction: 'N',
            systemsRevealedCount: 1,
            lastSystemName: 'Kepler',
            reason: 'out_of_range',
          },
        },
      },
    });
    expect(lost?.message).toContain('Aldrin-1 (Recon Probe Mk I, N) lost contact at Kepler');
    expect(lost?.subcategories).toEqual(['Aldrin-1']);
  });

  it('names the probes that charted systems while the ship stayed put', () => {
    const charted = entry({
      action: { type: 'TICK' },
      stateDiff: {
        revealedNodeIds: { prev: ['sol'], next: ['sol', 'vega'] },
        activeProbes: {
          prev: [probe('p1', { name: 'Aldrin-1' }), probe('p2', { name: 'Cook-1' })],
          next: [
            probe('p1', { name: 'Aldrin-1', discoveredCount: 1 }),
            probe('p2', { name: 'Cook-1' }),
          ],
        },
      },
    });
    expect(charted).toMatchObject({
      message: 'Aldrin-1 charted 1 system',
      subcategories: ['Aldrin-1'],
    });
  });

  it('says a legacy probe charted systems as plain "Probe"', () => {
    const charted = entry({
      action: { type: 'TICK' },
      stateDiff: { revealedNodeIds: { prev: [], next: ['vega'] } },
    });
    expect(charted?.message).toBe('Probe charted 1 system');
  });
});

describe('probe subcategories', () => {
  const row = (message: string, ...subcategories: string[]): LogEntry => ({
    timestamp: 1,
    phase: 'Hub',
    category: 'probe',
    message,
    subcategories,
  });
  const rows = [
    row('a', 'Aldrin-10'),
    row('b', 'Aldrin-2'),
    row('c', 'Aldrin-2', 'Cook-1'),
    row('d'),
  ];

  it('lists each name once in natural order', () => {
    expect(probeSubcategoriesOf(rows)).toEqual(['Aldrin-2', 'Aldrin-10', 'Cook-1']);
  });

  it('copies only the lines of the chosen probe', () => {
    const text = filteredLogCopyText({
      filter: 'probe',
      subcategory: 'Cook-1',
      debugFilter: 'all',
      logEntries: rows,
      financialLedger: [],
      debugEntries: [],
    });
    expect(text.split('\n')).toHaveLength(1);
    expect(text).toContain('c');
  });
});
