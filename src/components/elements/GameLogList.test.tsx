import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { LogEntry } from '@/components/layout/drawer/logTypes';
import { GameLogList } from './GameLogList';
import { newestFirst } from './logRows';

const entry = (timestamp: number, category: LogEntry['category'], message: string): LogEntry => ({
  timestamp,
  category,
  message,
  phase: 'Mining',
});

describe('newestFirst', () => {
  it('orders by time without touching the input, later position first on a tie', () => {
    const input = [entry(1, 'travel', 'a'), entry(2, 'travel', 'b'), entry(2, 'travel', 'c')];
    expect(newestFirst(input).map((e) => e.message)).toEqual(['c', 'b', 'a']);
    expect(input.map((e) => e.message)).toEqual(['a', 'b', 'c']);
  });
});

describe('GameLogList', () => {
  const entries = [entry(1, 'travel', 'Warped'), entry(2, 'mining', 'Mined Fe')];

  it('shows every row newest first under the all filter', () => {
    render(
      <GameLogList entries={entries} filter="all" formatTimestamp={(ms) => `t${String(ms)}`} />
    );
    const rows = screen.getAllByTestId('log-entry');
    expect(rows[0]).toHaveTextContent('Mined Fe');
    expect(rows[0]).toHaveTextContent('t2');
    expect(rows[1]).toHaveTextContent('Warped');
  });

  it('keeps only the rows about the chosen subcategory', () => {
    const tagged: LogEntry[] = [
      { ...entry(1, 'probe', 'Aldrin-1 launched'), subcategories: ['Aldrin-1'] },
      { ...entry(2, 'probe', 'Cook-1 launched'), subcategories: ['Cook-1'] },
    ];
    render(
      <GameLogList entries={tagged} filter="probe" subcategory="Cook-1" formatTimestamp={String} />
    );
    expect(screen.getAllByTestId('log-entry')).toHaveLength(1);
    expect(screen.getByText('Cook-1 launched')).toBeInTheDocument();
  });

  it('keeps only the chosen category', () => {
    render(<GameLogList entries={entries} filter="travel" formatTimestamp={String} />);
    expect(screen.getAllByTestId('log-entry')).toHaveLength(1);
  });

  it('names an empty log and an empty filter differently', () => {
    const { rerender } = render(<GameLogList entries={[]} filter="all" formatTimestamp={String} />);
    expect(screen.getByText('Log Empty')).toBeInTheDocument();
    rerender(<GameLogList entries={entries} filter="pirates" formatTimestamp={String} />);
    expect(screen.getByText('No entries of this type')).toBeInTheDocument();
  });
});
