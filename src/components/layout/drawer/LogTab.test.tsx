import { describe, it, expect, vi, beforeAll, beforeEach, type Mock } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LogTab } from './LogTab';
import * as logStorage from '@/lib/logStorage';
import * as featureFlags from '@/lib/featureFlags';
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

describe('LogTab', () => {
  beforeAll(() => {
    // Radix Select leans on pointer-capture and scroll APIs jsdom does not implement.
    Element.prototype.hasPointerCapture ??= () => false;
    Element.prototype.releasePointerCapture ??= () => {};
    Element.prototype.scrollIntoView ??= () => {};
  });

  beforeEach(() => {
    vi.clearAllMocks();
    (featureFlags.isControlEnabled as Mock).mockReturnValue(true);
  });

  it('is headed "Log" and shows "Log Empty" with no entries (and no filter or copy button)', () => {
    render(<LogTab logEntries={[]} />);
    expect(screen.getByText('Log')).toBeInTheDocument();
    expect(screen.getByText('Log Empty')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /copy logs/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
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

  it('filters by log type from the dropdown and says so when a type has no entries', async () => {
    render(<LogTab logEntries={entries} />);
    expect(rows()).toHaveLength(3);
    await userEvent.click(screen.getByRole('combobox', { name: 'Filter by type' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Mining' }));
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toHaveTextContent('Mined 1 Iron');

    await userEvent.click(screen.getByRole('combobox', { name: 'Filter by type' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Pirates' }));
    expect(screen.queryAllByTestId('log-entry')).toHaveLength(0);
    expect(screen.getByText('No entries of this type')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('combobox', { name: 'Filter by type' }));
    await userEvent.click(await screen.findByRole('option', { name: 'All types' }));
    expect(rows()).toHaveLength(3);
  });

  it('offers every log type in the dropdown', async () => {
    render(<LogTab logEntries={entries} />);
    await userEvent.click(screen.getByRole('combobox', { name: 'Filter by type' }));
    const labels = (await screen.findAllByRole('option')).map((o) => o.textContent);
    expect(labels).toEqual([
      'All types',
      'Travel',
      'Mining',
      'Trade',
      'Contracts',
      'Pirates',
      'Exploration',
      'System',
    ]);
  });

  it('Copy Logs copies every entry (unfiltered) as dated, typed lines and confirms', async () => {
    const copy = vi.spyOn(logStorage, 'copyTextSyncSafe').mockImplementation(() => {});
    render(<LogTab logEntries={entries} />);
    const button = screen.getByRole('button', { name: 'Copy Logs' });
    await userEvent.click(button);
    expect(copy).toHaveBeenCalledTimes(1);
    const text = copy.mock.calls[0][0];
    expect(text.split('\n')).toHaveLength(3);
    expect(text).toContain('Dec 6 14:32:07 [Travel] Arrived at System Kepler (Warp → Star System)');
    expect(button).toHaveTextContent('Copied!');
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
});
