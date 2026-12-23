import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { LogViewer } from './LogViewer';

const OPTIONS = [
  { value: 'all', label: 'All types' },
  { value: 'travel', label: 'Travel' },
];

describe('LogViewer', () => {
  it('shows the heading, the filter dropdown, the toolbar and the body', () => {
    render(
      <LogViewer
        filter="all"
        onFilterChange={vi.fn()}
        options={OPTIONS}
        toolbar={<span>tools</span>}
      >
        <p>lines</p>
      </LogViewer>
    );
    expect(screen.getByText('Log')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Filter by type' })).toHaveValue('all');
    expect(screen.getByText('tools')).toBeInTheDocument();
    expect(screen.getByText('lines')).toBeInTheDocument();
  });

  it('reports the chosen filter', async () => {
    const onFilterChange = vi.fn();
    render(
      <LogViewer filter="all" onFilterChange={onFilterChange} options={OPTIONS}>
        <p>lines</p>
      </LogViewer>
    );
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Filter by type' }),
      'travel'
    );
    expect(onFilterChange).toHaveBeenCalledWith('travel');
  });

  it('drops the heading when the pane titles the log itself', () => {
    render(
      <LogViewer filter="all" onFilterChange={vi.fn()} options={OPTIONS} heading={null}>
        <p>lines</p>
      </LogViewer>
    );
    expect(screen.queryByText('Log')).not.toBeInTheDocument();
  });
});
