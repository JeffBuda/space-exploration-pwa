import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { appendDebugLog, clearDebugLog, getDebugLog, type DebugLogEntry } from '@/lib/debugLog';
import { DebugLogPanel, DebugLogSection, MAX_RENDERED_DEBUG_ROWS } from './DebugLogPanel';

const at = new Date(2026, 11, 11, 9, 5, 7, 42).getTime();

const ENTRIES: DebugLogEntry[] = [
  { id: 1, timestampMs: at, label: 'StarBot', text: '"status" -> status', category: 'starbot' },
  {
    id: 2,
    timestampMs: at + 120,
    label: 'StarBot',
    text: '"help" -> help',
    category: 'starbot',
  },
];

const MIXED_ENTRIES: DebugLogEntry[] = [
  ...ENTRIES,
  {
    id: 3,
    timestampMs: at + 200,
    label: 'voice-api',
    text: 's1 start requested',
    category: 'voice',
  },
  { id: 4, timestampMs: at + 400, label: 'voice-api', text: 's1 onend duration=900ms' },
];

beforeEach(() => {
  clearDebugLog();
});

describe('DebugLogPanel', () => {
  it('lists lines newest first with millisecond times, labels and the line count', () => {
    render(<DebugLogPanel entries={ENTRIES} onClear={vi.fn()} />);
    const rows = screen.getAllByTestId('debug-log-entry');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('09:05:07.162');
    expect(within(rows[0]).getByText('StarBot')).toBeInTheDocument();
    expect(rows[1]).toHaveTextContent('"status" -> status');
    expect(screen.getByText('2 lines')).toBeInTheDocument();
  });

  it('lists only the newest lines of a long log', () => {
    const total = MAX_RENDERED_DEBUG_ROWS + 50;
    const long = Array.from({ length: total }, (_, i) => ({
      id: i + 1,
      timestampMs: at + i,
      label: 'voice-api',
      text: `line ${String(i + 1)}`,
    }));
    render(<DebugLogPanel entries={long} onClear={vi.fn()} />);
    const rows = screen.getAllByTestId('debug-log-entry');
    expect(rows).toHaveLength(MAX_RENDERED_DEBUG_ROWS);
    expect(rows[0]).toHaveTextContent(`line ${String(total)}`);
    expect(rows[rows.length - 1]).toHaveTextContent('line 51');
    expect(screen.getByText(`${String(total)} lines`)).toBeInTheDocument();
  });

  it('says so when there are no lines', () => {
    render(<DebugLogPanel entries={[]} onClear={vi.fn()} />);
    expect(screen.getByText('No debug lines yet')).toBeInTheDocument();
  });

  it('has no copy button, Mark now button, or viewport experiments of its own', () => {
    render(<DebugLogPanel entries={ENTRIES} onClear={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Copy Debug Log' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Copy Logs' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark now' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('viewport-experiments')).not.toBeInTheDocument();
  });

  it('filters rows to the selected category', async () => {
    render(<DebugLogPanel entries={MIXED_ENTRIES} onClear={vi.fn()} />);
    expect(screen.getAllByTestId('debug-log-entry')).toHaveLength(4);
    await userEvent.selectOptions(screen.getByLabelText('Filter debug logs by category'), 'voice');
    const rows = screen.getAllByTestId('debug-log-entry');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('s1 onend duration=900ms');
    expect(screen.getByText('2 lines')).toBeInTheDocument();
    expect(screen.queryByText('"help" -> help')).not.toBeInTheDocument();
  });

  it('shows only StarBot lines under StarBot and says so for an empty category', async () => {
    render(<DebugLogPanel entries={MIXED_ENTRIES} onClear={vi.fn()} />);
    await userEvent.selectOptions(
      screen.getByLabelText('Filter debug logs by category'),
      'starbot'
    );
    expect(screen.getAllByTestId('debug-log-entry')).toHaveLength(2);
    expect(screen.queryByText('s1 start requested')).not.toBeInTheDocument();
  });

  it('says so when the selected category has no lines', async () => {
    render(<DebugLogPanel entries={ENTRIES} onClear={vi.fn()} />);
    await userEvent.selectOptions(screen.getByLabelText('Filter debug logs by category'), 'voice');
    expect(screen.getByText('No Voice API lines yet')).toBeInTheDocument();
  });

  it('hands Clear to its callback', async () => {
    const onClear = vi.fn();
    render(<DebugLogPanel entries={ENTRIES} onClear={onClear} />);
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });
});

describe('DebugLogSection', () => {
  it('follows the live log as lines are appended without rendering viewport experiments', () => {
    render(<DebugLogSection />);
    expect(screen.getByText('No debug lines yet')).toBeInTheDocument();
    expect(screen.queryByTestId('viewport-experiments')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark now' })).not.toBeInTheDocument();
    act(() => {
      appendDebugLog('voice-api', 's1 start requested', undefined, 'voice');
    });
    expect(screen.getByTestId('debug-log-entry')).toHaveTextContent('s1 start requested');
  });

  it('Clear empties the log cleanly', async () => {
    appendDebugLog('voice-api', 'old', undefined, 'voice');
    render(<DebugLogSection />);
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(getDebugLog()).toEqual([]);
    expect(screen.getByText('No debug lines yet')).toBeInTheDocument();
  });
});
