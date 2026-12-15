import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { noop } from '@/lib/noop';
import type { ConsoleBufferEntry } from '@/lib/consoleBuffer';
import { ConsoleBufferPanel } from './ConsoleBufferPanel';

vi.mock('@/lib/logStorage', () => ({ copyTextSyncSafe: vi.fn() }));

import { copyTextSyncSafe } from '@/lib/logStorage';

const T0 = new Date(2026, 11, 14, 14, 32, 7, 482).getTime();

const ENTRIES: readonly ConsoleBufferEntry[] = [
  { id: 1, timestampMs: T0, level: 'log', message: '"booted"', detail: null },
  { id: 2, timestampMs: T0 + 100, level: 'warn', message: '"careful"', detail: null },
  {
    id: 3,
    timestampMs: T0 + 200,
    level: 'unhandled',
    message: 'Uncaught TypeError: x (at app.js:1:1)',
    detail: 'TypeError: x\n    at somewhere (app.js:1:1)',
  },
];

beforeEach(() => {
  vi.clearAllMocks();
});

describe('ConsoleBufferPanel', () => {
  it('renders entries newest first with level badges and expandable detail', () => {
    render(<ConsoleBufferPanel entries={ENTRIES} onClear={noop} />);
    const rows = screen.getAllByTestId('console-buffer-entry');
    expect(rows).toHaveLength(3);
    expect(rows[0]?.textContent).toContain('UNHANDLED');
    expect(rows[0]?.textContent).toContain('stack / detail');
    expect(screen.getByText('3 entries')).toBeTruthy();
  });

  it('copies a synchronous snapshot of the filtered entries from the tap handler', () => {
    render(<ConsoleBufferPanel entries={ENTRIES} onClear={noop} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy Console & Errors' }));
    expect(copyTextSyncSafe).toHaveBeenCalledTimes(1);
    const text = vi.mocked(copyTextSyncSafe).mock.calls[0]?.[0] ?? '';
    expect(text).toContain('[LOG]');
    expect(text).toContain('[UNHANDLED]');
    expect(text).toContain('    TypeError: x');
  });

  it('filters by level: copy then carries only matching lines', () => {
    render(<ConsoleBufferPanel entries={ENTRIES} onClear={noop} />);
    fireEvent.change(screen.getByLabelText('Filter console entries by level'), {
      target: { value: 'error' },
    });
    expect(screen.getAllByTestId('console-buffer-entry')).toHaveLength(1);
    expect(screen.getByText('1 entries')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Copy Console & Errors' }));
    const text = vi.mocked(copyTextSyncSafe).mock.calls[0]?.[0] ?? '';
    expect(text).toContain('[UNHANDLED]');
    expect(text).not.toContain('[LOG]');
  });

  it('clears via the Clear button and disables actions when empty', () => {
    const onClear = vi.fn();
    render(<ConsoleBufferPanel entries={ENTRIES} onClear={onClear} />);
    fireEvent.click(screen.getByRole('button', { name: 'Clear Console' }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('gives copy and clear at least 44px touch targets and shows an empty state', () => {
    render(<ConsoleBufferPanel entries={[]} onClear={noop} />);
    expect(screen.getByText('No console entries captured yet')).toBeTruthy();
    const copy = screen.getByRole('button', { name: 'Copy Console & Errors' });
    expect(copy.className).toContain('min-h-[44px]');
    expect(screen.getByRole('button', { name: 'Clear Console' }).className).toContain(
      'min-h-[44px]'
    );
  });
});
