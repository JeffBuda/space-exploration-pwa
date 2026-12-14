import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as logStorage from '@/lib/logStorage';
import { appendDebugLog, clearDebugLog, getDebugLog, type DebugLogEntry } from '@/lib/debugLog';
import * as diagnostics from '@/hooks/useViewportDiagnostics';
import { DebugLogPanel, DebugLogSection, MAX_RENDERED_DEBUG_ROWS } from './DebugLogPanel';

const at = new Date(2026, 11, 11, 9, 5, 7, 42).getTime();

const ENTRIES: DebugLogEntry[] = [
  { id: 1, timestampMs: at, label: 'focusin INPUT', text: 'vv 390x844' },
  { id: 2, timestampMs: at + 120, label: 'vv.resize', text: 'vv 390x464' },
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
  { id: 4, timestampMs: at + 300, label: 'StarBot', text: '"help" -> help', category: 'starbot' },
  { id: 5, timestampMs: at + 400, label: 'voice-api', text: 's1 onend duration=900ms' },
];

beforeEach(() => {
  clearDebugLog();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('DebugLogPanel', () => {
  it('lists lines newest first with millisecond times, labels and the line count', () => {
    render(<DebugLogPanel entries={ENTRIES} onMark={vi.fn()} onClear={vi.fn()} />);
    const rows = screen.getAllByTestId('debug-log-entry');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('09:05:07.162');
    expect(within(rows[0]).getByText('vv.resize')).toBeInTheDocument();
    expect(rows[1]).toHaveTextContent('focusin INPUT');
    expect(screen.getByText('2 lines')).toBeInTheDocument();
  });

  it('lists only the newest lines of a long log, yet copies every one', async () => {
    const copy = vi.spyOn(logStorage, 'copyTextSyncSafe').mockImplementation(() => undefined);
    const total = MAX_RENDERED_DEBUG_ROWS + 50;
    const long = Array.from({ length: total }, (_, i) => ({
      id: i + 1,
      timestampMs: at + i,
      label: 'tick',
      text: `line ${String(i + 1)}`,
    }));
    render(<DebugLogPanel entries={long} onMark={vi.fn()} onClear={vi.fn()} />);
    const rows = screen.getAllByTestId('debug-log-entry');
    expect(rows).toHaveLength(MAX_RENDERED_DEBUG_ROWS);
    expect(rows[0]).toHaveTextContent(`line ${String(total)}`);
    expect(rows[rows.length - 1]).toHaveTextContent('line 51');
    expect(screen.getByText(`${String(total)} lines`)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Copy Debug Log' }));
    expect(copy.mock.calls[0]?.[0].split('\n')).toHaveLength(total);
  });

  it('says so when there are no lines, and disables copying', () => {
    render(<DebugLogPanel entries={[]} onMark={vi.fn()} onClear={vi.fn()} />);
    expect(screen.getByText('No debug lines yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy Debug Log' })).toBeDisabled();
  });

  it('copies the whole trace oldest first and confirms', async () => {
    const copy = vi.spyOn(logStorage, 'copyTextSyncSafe').mockImplementation(() => undefined);
    render(<DebugLogPanel entries={ENTRIES} onMark={vi.fn()} onClear={vi.fn()} />);
    const button = screen.getByRole('button', { name: 'Copy Debug Log' });
    await userEvent.click(button);
    expect(copy).toHaveBeenCalledWith(
      '09:05:07.042 [focusin INPUT] vv 390x844\n09:05:07.162 [vv.resize] vv 390x464'
    );
    expect(button).toHaveTextContent('Copied!');
  });

  it('filters rows and the copied text to the selected category', async () => {
    const copy = vi.spyOn(logStorage, 'copyTextSyncSafe').mockImplementation(() => undefined);
    render(<DebugLogPanel entries={MIXED_ENTRIES} onMark={vi.fn()} onClear={vi.fn()} />);
    expect(screen.getAllByTestId('debug-log-entry')).toHaveLength(5);
    await userEvent.selectOptions(screen.getByLabelText('Filter debug logs by category'), 'voice');
    const rows = screen.getAllByTestId('debug-log-entry');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('s1 onend duration=900ms');
    expect(screen.getByText('2 lines')).toBeInTheDocument();
    expect(screen.queryByText('vv 390x464')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Copy Debug Log' }));
    const copied = copy.mock.calls[0]?.[0] ?? '';
    expect(copied.split('\n')).toHaveLength(2);
    expect(copied).toContain('[voice-api] s1 start requested');
    expect(copied).not.toContain('vv 390x464');
  });

  it('shows only render lines under Render and says so for an empty category', async () => {
    render(<DebugLogPanel entries={MIXED_ENTRIES} onMark={vi.fn()} onClear={vi.fn()} />);
    await userEvent.selectOptions(screen.getByLabelText('Filter debug logs by category'), 'render');
    expect(screen.getAllByTestId('debug-log-entry')).toHaveLength(2);
    expect(screen.queryByText('s1 start requested')).not.toBeInTheDocument();
  });

  it('says so when the selected category has no lines, and disables copying', async () => {
    render(<DebugLogPanel entries={ENTRIES} onMark={vi.fn()} onClear={vi.fn()} />);
    await userEvent.selectOptions(screen.getByLabelText('Filter debug logs by category'), 'voice');
    expect(screen.getByText('No Voice API lines yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy Debug Log' })).toBeDisabled();
  });

  it('hands Mark now and Clear to its callbacks', async () => {
    const onMark = vi.fn();
    const onClear = vi.fn();
    render(<DebugLogPanel entries={ENTRIES} onMark={onMark} onClear={onClear} />);
    await userEvent.click(screen.getByRole('button', { name: 'Mark now' }));
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onMark).toHaveBeenCalledTimes(1);
    expect(onClear).toHaveBeenCalledTimes(1);
  });
});

describe('DebugLogSection', () => {
  it('follows the live log as lines are appended', () => {
    render(<DebugLogSection />);
    expect(screen.getByText('No debug lines yet')).toBeInTheDocument();
    act(() => {
      appendDebugLog('tick', 'vv 390x844');
    });
    expect(screen.getByTestId('debug-log-entry')).toHaveTextContent('vv 390x844');
  });

  it('stacks the subtype select immediately above the gap experiments, and a tap runs one', async () => {
    const mark = vi.spyOn(diagnostics, 'markViewportTrace').mockImplementation(() => undefined);
    render(<DebugLogSection />);
    const subtypeSelect = screen.getByLabelText('Filter debug logs by category');
    const experimentsEl = screen.getByTestId('viewport-experiments');
    // DOM order: subtype select first, experiments immediately below it (nothing between).
    expect(
      subtypeSelect.compareDocumentPosition(experimentsEl) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    const experiments = within(experimentsEl);
    expect(experiments.getAllByRole('button')).toHaveLength(3);
    await userEvent.click(experiments.getByRole('button', { name: 'lvh shell + red strip' }));
    expect(mark).toHaveBeenCalledWith('exp lvh-strip: on');
    await userEvent.click(experiments.getByRole('button', { name: 'lvh shell + red strip' }));
    expect(document.documentElement).not.toHaveAttribute('data-viewport-experiment');
  });

  it('Mark now asks the viewport trace for a snapshot', async () => {
    const mark = vi.spyOn(diagnostics, 'markViewportTrace').mockImplementation(() => undefined);
    render(<DebugLogSection />);
    await userEvent.click(screen.getByRole('button', { name: 'Mark now' }));
    expect(mark).toHaveBeenCalledWith('mark');
  });

  it('Clear empties the log, then marks so the next trace starts with a snapshot', async () => {
    const mark = vi.spyOn(diagnostics, 'markViewportTrace').mockImplementation(() => undefined);
    appendDebugLog('tick', 'old');
    render(<DebugLogSection />);
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(getDebugLog()).toEqual([]);
    expect(mark).toHaveBeenCalledWith('cleared');
  });
});
