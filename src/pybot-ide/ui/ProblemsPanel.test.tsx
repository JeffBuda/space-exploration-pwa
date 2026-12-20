import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { problemsOf } from '../check/problems';
import { ProblemsPanel } from './ProblemsPanel';

describe('ProblemsPanel', () => {
  it('says the script passes Check when there are no problems', () => {
    render(<ProblemsPanel problems={[]} />);
    expect(screen.getByText('No problems. The script passes Check.')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Problems' })).not.toBeInTheDocument();
  });

  it('lists each problem with its line, column and plain message', () => {
    render(<ProblemsPanel problems={problemsOf('x = 1\n')} />);
    const list = screen.getByRole('list', { name: 'Problems' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent(/^Line 1, column 1: .+/);
  });

  it('keeps the order Check reports, so the first row is the first problem in the script', () => {
    const source = 'def main():\n    a = lambda: 1\n    b = lambda: 2\n';
    render(<ProblemsPanel problems={problemsOf(source)} />);
    const rows = within(screen.getByRole('list', { name: 'Problems' })).getAllByRole('listitem');
    const lines = rows.map((row) => Number(/Line (\d+)/.exec(row.textContent ?? '')?.[1]));
    expect(lines).toEqual([...lines].sort((a, b) => a - b));
  });
});
