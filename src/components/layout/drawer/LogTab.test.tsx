import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LogTab } from './LogTab';
import * as logStorage from '@/lib/logStorage';
import * as featureFlags from '@/lib/featureFlags';
import { appendDebugLog, clearDebugLog } from '@/lib/debugLog';
import { appendPyBotVmLog, clearPyBotVmLog } from '@/lib/pybotVmLog';
import type { LogEntry } from './logFormat';

vi.mock('@/lib/logStorage');
vi.mock('@/lib/featureFlags');

const T0 = new Date(2026, 11, 6, 14, 32, 7).getTime();

const entries: LogEntry[] = [
  {
    timestamp: T0,
    phase: 'Warp → Star System',
    message: 'Arrived at System Kepler',
    category: 'travel',
  },
  {
    timestamp: T0 + 5_000,
    phase: 'Mining',
    message: 'Mined 1 Iron (Fe) on Kepler b',
    category: 'mining',
  },
  {
    timestamp: T0 + 9_000,
    phase: 'Market',
    message: 'Sold 3 Iron (Fe) for 30 CR at Kepler',
    category: 'trade',
  },
];

const rows = () => screen.getAllByTestId('log-entry');

const filterSelect = () => screen.getByRole('combobox', { name: 'Filter by type' });

async function pickFilter(value: string): Promise<void> {
  await userEvent.selectOptions(filterSelect(), value);
}

describe('LogTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearDebugLog();
    clearPyBotVmLog();
    (featureFlags.isControlEnabled as Mock).mockReturnValue(true);
  });

  it('is headed "Log" and shows "Log Empty" with no entries (copy icon disabled)', () => {
    render(<LogTab logEntries={[]} />);
    expect(screen.getByText('Log')).toBeInTheDocument();
    expect(screen.getByText('Log Empty')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /copy logs/i })).toBeDisabled();
  });

  it('keeps the filter select, with Debug, even while the game log is empty', () => {
    render(<LogTab logEntries={[]} />);
    const select = filterSelect();
    expect(within(select).getByRole('option', { name: 'Debug' })).toBeInTheDocument();
  });

  it('shows each entry with a concise date and time, its type, message and pretty phase', () => {
    render(<LogTab logEntries={[entries[0]]} />);
    const row = rows()[0];
    expect(row).toHaveTextContent('Dec 6 14:32:07');
    expect(within(row).getByText('Travel')).toBeInTheDocument();
    expect(within(row).getByText('Arrived at System Kepler')).toBeInTheDocument();
    expect(within(row).getByText('Warp → Star System')).toBeInTheDocument();
    expect(row.textContent).not.toMatch(/IN_TRANSIT|STAR_SYSTEM_HUB/);
  });

  it('lists newest first without mutating the input, ties broken by later position', () => {
    const shuffled = [entries[1], entries[2], entries[0]];
    const snapshot = shuffled.map((e) => ({ ...e }));
    render(<LogTab logEntries={shuffled} />);
    expect(rows().map((r) => r.textContent)).toEqual([
      expect.stringContaining('Sold 3 Iron'),
      expect.stringContaining('Mined 1 Iron'),
      expect.stringContaining('Arrived at System Kepler'),
    ]);
    expect(shuffled).toEqual(snapshot);
  });

  it('keeps later-logged entries first when timestamps tie', () => {
    const tied = [
      { ...entries[0], message: 'FIRST' },
      { ...entries[0], message: 'SECOND' },
    ];
    render(<LogTab logEntries={tied} />);
    expect(rows().map((r) => r.textContent)).toEqual([
      expect.stringContaining('SECOND'),
      expect.stringContaining('FIRST'),
    ]);
  });

  it('filters by log type from the select and says so when a type has no entries', async () => {
    render(<LogTab logEntries={entries} />);
    expect(rows()).toHaveLength(3);
    await pickFilter('mining');
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toHaveTextContent('Mined 1 Iron');

    await pickFilter('pirates');
    expect(screen.queryAllByTestId('log-entry')).toHaveLength(0);
    expect(screen.getByText('No entries of this type')).toBeInTheDocument();

    await pickFilter('all');
    expect(rows()).toHaveLength(3);
  });

  it('shows only AutoPylot lines under the AutoPylot filter', async () => {
    const autopylotLine: LogEntry = {
      timestamp: T0 + 12_000,
      phase: 'Star System',
      message: 'AutoPylot (Starter Miner) sent ENGAGE_WARP',
      category: 'autopylot',
    };
    const probeLine: LogEntry = {
      timestamp: T0 + 13_000,
      phase: 'Star System',
      message: 'Launched Recon Probe Mk I toward NE',
      category: 'probe',
    };
    render(<LogTab logEntries={[...entries, autopylotLine, probeLine]} />);
    await pickFilter('autopylot');
    expect(rows()).toHaveLength(1);
    expect(within(rows()[0]).getByText('AutoPylot')).toBeInTheDocument();
    expect(rows()[0]).toHaveTextContent('AutoPylot (Starter Miner) sent ENGAGE_WARP');
    await pickFilter('probe');
    expect(rows()).toHaveLength(1);
    expect(within(rows()[0]).getByText('Probe')).toBeInTheDocument();
    expect(rows()[0]).toHaveTextContent('Launched Recon Probe Mk I toward NE');
    await pickFilter('travel');
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toHaveTextContent('Arrived at System Kepler');
  });

  it('offers every log type as an option in the "Filter by type" select', () => {
    render(<LogTab logEntries={entries} />);
    expect(
      within(filterSelect())
        .getAllByRole('option')
        .map((o) => o.textContent)
    ).toEqual([
      'All types',
      'Travel',
      'Mining',
      'Trade',
      'Contracts',
      'Pirates',
      'Exploration',
      'Probe',
      'AutoPylot',
      'System',
      'PythonVM',
      'Financial',
      'StarBot',
      'Debug',
    ]);
  });

  it('shows PythonVM telemetry under the PythonVM filter, supports Copy Logs and Clear', async () => {
    const copy = vi.spyOn(logStorage, 'copyTextSyncSafe').mockImplementation(() => {});
    appendPyBotVmLog(
      [
        {
          elapsedSeconds: 120,
          entityKind: 'ship',
          entityId: 'autopylot',
          instructions: 412,
          peakStack: 5,
          allocations: 88,
          memoryBytes: 256,
          elapsedMs: 1.4,
          checkDurationMs: 0.7,
          debugEvent: 'breakpoint()',
          message: 'AutoPylot tick completed (debug no-op)',
        },
        {
          elapsedSeconds: 125,
          entityKind: 'probe',
          entityId: 'probe-1',
          instructions: 95,
          peakStack: 3,
          allocations: 12,
          memoryBytes: 64,
          elapsedMs: 0.6,
          faultKind: 'ZeroDivisionError',
          workerReset: true,
          message: 'Probe script faulted and worker reset',
        },
      ],
      T0
    );
    render(<LogTab logEntries={entries} />);
    expect(screen.queryByTestId('pybot-vm-log')).not.toBeInTheDocument();
    await pickFilter('pythonvm');
    const panel = screen.getByTestId('pybot-vm-log');
    expect(panel).toHaveTextContent('2 events');
    expect(panel).toHaveTextContent('1 faults');
    expect(panel).toHaveTextContent('1 resets');
    expect(panel).toHaveTextContent('instr 412 · stack 5 · alloc 88 · mem 256 B · 1.4 ms');
    expect(panel).toHaveTextContent('check 0.7 ms');
    expect(panel).toHaveTextContent('debug: breakpoint()');
    expect(panel).toHaveTextContent('ZeroDivisionError');
    expect(panel).toHaveTextContent('Worker reset');

    await userEvent.click(screen.getByRole('button', { name: 'Copy Logs' }));
    expect(copy).toHaveBeenCalledTimes(1);
    expect(copy.mock.calls[0]?.[0]).toContain('[PythonVM:ship:autopylot]');
    expect(copy.mock.calls[0]?.[0]).toContain('fault=ZeroDivisionError');

    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByText('No PythonVM telemetry yet')).toBeInTheDocument();
    copy.mockRestore();
  });

  it('opens an instruction trace under the PythonVM filter and copies it with the summary', async () => {
    const copy = vi.spyOn(logStorage, 'copyTextSyncSafe').mockImplementation(() => {});
    appendPyBotVmLog(
      [
        {
          elapsedSeconds: 10,
          entityKind: 'ship',
          entityId: 'autopylot',
          instructions: 2,
          peakStack: 1,
          allocations: 0,
          memoryBytes: 0,
          elapsedMs: 0.1,
          message: 'AutoPylot tick completed',
          trace: [
            { seq: 1, line: 3, col: 5, kind: 'Assign', cost: 1, total: 1 },
            { seq: 2, line: 3, col: 9, kind: 'Constant', cost: 1, total: 2, result: '7' },
          ],
        },
      ],
      T0
    );
    render(<LogTab logEntries={entries} />);
    await pickFilter('pythonvm');
    expect(screen.queryByLabelText('Instruction trace')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Show 2 trace entries' }));
    const trace = screen.getByLabelText('Instruction trace');
    expect(trace).toHaveTextContent('Assign');
    expect(trace).toHaveTextContent('-> 7');

    await userEvent.click(screen.getByRole('button', { name: 'Copy Logs' }));
    expect(copy.mock.calls[0]?.[0]).toContain('  #00002 L3:9');
    copy.mockRestore();
  });

  it('shows the financial ledger under the Financial filter', async () => {
    const onDismissFinancialAlert = vi.fn();
    render(
      <LogTab
        logEntries={entries}
        financialLedger={[
          {
            id: 'e1',
            timestampElapsedSeconds: 3600,
            kind: 'MAINTENANCE_BILL',
            deltaCredits: -5,
            balanceAfter: 95,
            systemId: 'sol',
            description: 'Hourly maintenance at Sol (-5 CR)',
          },
          {
            id: 'e2',
            timestampElapsedSeconds: 3700,
            kind: 'MARKET_SELL',
            deltaCredits: 42,
            balanceAfter: 137,
            systemId: 'sol',
            description: 'Sold 2 × Fe (+42 CR)',
          },
        ]}
        financialAlerts={[
          {
            id: 'LOW_BALANCE-3800',
            kind: 'LOW_BALANCE',
            message: 'Low balance warning',
            triggeredAtElapsedSeconds: 3800,
          },
        ]}
        onDismissFinancialAlert={onDismissFinancialAlert}
      />
    );
    expect(screen.getByText('Low balance warning')).toBeInTheDocument();
    await pickFilter('financial');
    const rows = screen.getAllByTestId('financial-entry');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('+42 CR');
    expect(rows[0]).toHaveTextContent('Balance 137 CR');
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss financial alert' }));
    expect(onDismissFinancialAlert).toHaveBeenCalledWith('LOW_BALANCE-3800');
  });

  it('shows the Debug trace only under its own filter, never in All types', async () => {
    appendDebugLog('voice-api', 's1 start requested', undefined, 'voice');
    render(<LogTab logEntries={entries} />);
    expect(screen.queryByTestId('debug-log')).not.toBeInTheDocument();
    expect(rows()).toHaveLength(3);

    await pickFilter('debug');
    expect(screen.getByText('Loading Debug log…')).toBeInTheDocument();
    expect(await screen.findByTestId('debug-log')).toHaveTextContent('s1 start requested');
    expect(screen.queryAllByTestId('log-entry')).toHaveLength(0);

    await pickFilter('all');
    expect(screen.queryByTestId('debug-log')).not.toBeInTheDocument();
    expect(rows()).toHaveLength(3);
  });

  // After the lazy-load test above: picking Debug here must not warm the chunk for it.
  it('puts the Debug subtype select beside the type select without viewport experiments', async () => {
    render(<LogTab logEntries={entries} />);
    await pickFilter('debug');
    const typeSelect = filterSelect();
    const subtypeSelect = await screen.findByLabelText('Filter debug logs by category');
    await screen.findByTestId('debug-log');
    // Both selects share the same filter row (side by side, not stacked):
    // select -> SelectField wrapper div -> the row.
    expect(typeSelect.parentElement?.parentElement).toBe(
      subtypeSelect.parentElement?.parentElement
    );
    expect(screen.queryByTestId('viewport-experiments')).not.toBeInTheDocument();
  });

  it('shows only StarBot lines under the StarBot filter and clears just those', async () => {
    appendDebugLog('StarBot', '"scan Ghost" -> ERROR Unknown or unrevealed target "Ghost".');
    appendDebugLog('voice-api', 's1 start requested', undefined, 'voice');
    render(<LogTab logEntries={entries} />);
    expect(screen.queryByTestId('starbot-log')).not.toBeInTheDocument();
    expect(rows()).toHaveLength(3);

    await pickFilter('starbot');
    const panel = await screen.findByTestId('starbot-log');
    expect(panel).toHaveTextContent('"scan Ghost" -> ERROR Unknown or unrevealed target "Ghost".');
    expect(panel).not.toHaveTextContent('s1 start requested');
    expect(screen.queryAllByTestId('log-entry')).toHaveLength(0);
    // The row's Copy Logs icon stays and copies just the StarBot lines.
    expect(screen.getByRole('button', { name: 'Copy Logs' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByText('No StarBot lines yet')).toBeInTheDocument();

    await pickFilter('debug');
    expect(await screen.findByTestId('debug-log')).toHaveTextContent('s1 start requested');
  });

  it('keeps the icon-only Copy Logs on the filter row while Debug is selected (no Copy Debug Log)', async () => {
    render(<LogTab logEntries={entries} />);
    const button = screen.getByRole('button', { name: 'Copy Logs' });
    expect(button).toBeInTheDocument();
    expect(button).not.toHaveTextContent('Copy Logs');
    await pickFilter('debug');
    const typeSelect = filterSelect();
    const subtypeSelect = await screen.findByLabelText('Filter debug logs by category');
    const copyButton = await screen.findByRole('button', { name: 'Copy Logs' });
    // One row: type select, subtype select, copy icon.
    expect(typeSelect.parentElement?.parentElement).toBe(
      subtypeSelect.parentElement?.parentElement
    );
    expect(copyButton.parentElement).toBe(typeSelect.parentElement?.parentElement);
    expect(screen.queryByRole('button', { name: 'Copy Debug Log' })).not.toBeInTheDocument();
  });

  it('Copy Logs copies only the currently filtered game entries (icon button)', async () => {
    const copy = vi.spyOn(logStorage, 'copyTextSyncSafe').mockImplementation(() => {});
    render(<LogTab logEntries={entries} />);
    await pickFilter('mining');
    await userEvent.click(screen.getByRole('button', { name: 'Copy Logs' }));
    expect(copy).toHaveBeenCalledTimes(1);
    const filtered = copy.mock.calls[0][0];
    expect(filtered.split('\n')).toHaveLength(1);
    expect(filtered).toContain('Mined 1 Iron (Fe) on Kepler b');
    expect(filtered).not.toContain('Arrived at System Kepler');

    await pickFilter('all');
    await userEvent.click(screen.getByRole('button', { name: 'Copy Logs' }));
    const all = copy.mock.calls[1][0];
    expect(all.split('\n')).toHaveLength(3);
    expect(all).toContain('Dec 6 14:32:07 [Travel] Arrived at System Kepler (Warp → Star System)');
    copy.mockRestore();
  });

  it('Copy Logs in the Debug view copies only the subtype-filtered debug lines', async () => {
    const copy = vi.spyOn(logStorage, 'copyTextSyncSafe').mockImplementation(() => {});
    appendDebugLog('StarBot', '"help" -> help', undefined, 'starbot');
    appendDebugLog('voice-api', 's1 start requested', undefined, 'voice');
    appendDebugLog('voice-api', 's1 onend', undefined, 'voice');
    render(<LogTab logEntries={entries} />);
    await pickFilter('debug');
    await screen.findByTestId('debug-log');
    await userEvent.selectOptions(screen.getByLabelText('Filter debug logs by category'), 'voice');
    await userEvent.click(screen.getByRole('button', { name: 'Copy Logs' }));
    const text = copy.mock.calls[0]?.[0] ?? '';
    expect(text.split('\n')).toHaveLength(2);
    expect(text).toContain('[voice-api] s1 start requested');
    expect(text).not.toContain('"help" -> help');
    copy.mockRestore();
  });

  it('hides Copy Logs when its feature flag is off', () => {
    (featureFlags.isControlEnabled as Mock).mockReturnValue(false);
    render(<LogTab logEntries={entries} />);
    expect(screen.queryByRole('button', { name: /copy logs/i })).not.toBeInTheDocument();
  });

  it('shows contract alerts above the log, newest first', () => {
    const alerts = [
      { id: 'a@1', timestamp: 1, kind: 'CONTRACT_EXPIRED' as const, message: 'older' },
      { id: 'b@2', timestamp: 2, kind: 'CONTRACT_EXPIRED' as const, message: 'newer' },
    ];
    render(<LogTab logEntries={entries} contractAlerts={alerts} />);
    const shown = screen.getAllByTestId('contract-alert-entry');
    expect(shown.map((a) => a.textContent)).toEqual([
      expect.stringContaining('newer'),
      expect.stringContaining('older'),
    ]);
  });

  it('words alerts as a warning "Contract Expired" pill and dismisses one from its top-right X', async () => {
    const onDismiss = vi.fn();
    const alerts = [
      { id: 'a@1', timestamp: 1, kind: 'CONTRACT_EXPIRED' as const, message: 'older' },
    ];
    render(
      <LogTab logEntries={entries} contractAlerts={alerts} onDismissContractAlert={onDismiss} />
    );
    const alert = screen.getByTestId('contract-alert-entry');
    expect(alert).toHaveTextContent('Contract Expired');
    expect(alert).not.toHaveTextContent('_');
    await userEvent.click(within(alert).getByRole('button', { name: 'Dismiss contract alert' }));
    expect(onDismiss).toHaveBeenCalledWith('a@1');
  });

  it('scrolls inside a bounded list', () => {
    render(<LogTab logEntries={entries} />);
    expect(screen.getByTestId('scrollable-list')).toHaveClass('max-h-[300px]');
  });

  it('offers a probe dropdown under the Probe type that narrows the list and the copy text', async () => {
    const probeRow = (offset: number, message: string, name: string): LogEntry => ({
      timestamp: T0 + offset,
      phase: 'Hub',
      message,
      category: 'probe',
      subcategories: [name],
    });
    const copy = vi.spyOn(logStorage, 'copyTextSyncSafe').mockImplementation(() => {});
    render(
      <LogTab
        logEntries={[
          ...entries,
          probeRow(20_000, 'Launched Cook-1 toward N', 'Cook-1'),
          probeRow(30_000, 'Launched Aldrin-1 toward E', 'Aldrin-1'),
        ]}
      />
    );
    expect(screen.queryByRole('combobox', { name: 'Filter probe logs by probe' })).toBeNull();
    await pickFilter('probe');
    const byProbe = screen.getByRole('combobox', { name: 'Filter probe logs by probe' });
    expect(
      within(byProbe)
        .getAllByRole('option')
        .map((option) => option.textContent)
    ).toEqual(['All probes', 'Aldrin-1', 'Cook-1']);
    expect(rows()).toHaveLength(2);
    await userEvent.selectOptions(byProbe, 'Cook-1');
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toHaveTextContent('Launched Cook-1 toward N');
    await userEvent.click(screen.getByRole('button', { name: 'Copy Logs' }));
    expect(copy.mock.calls[0]?.[0]).toContain('Cook-1');
    expect(copy.mock.calls[0]?.[0]).not.toContain('Aldrin-1');
    copy.mockRestore();
  });
});
