import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NewRunConfirm } from './NewRunConfirm';

describe('NewRunConfirm', () => {
  it('offers to copy the current seed before erasing', async () => {
    render(<NewRunConfirm seed="sol-prime-001" onConfirm={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Start New Run…' }));
    expect(screen.getByText('Current seed')).toBeInTheDocument();
    expect(screen.getByText('sol-prime-001')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Copy seed' }));
    expect(screen.getByRole('button', { name: 'Copied!' })).toBeInTheDocument();
  });

  it('shows no copy row without a seed', async () => {
    render(<NewRunConfirm onConfirm={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Start New Run…' }));
    expect(screen.queryByRole('button', { name: 'Copy seed' })).not.toBeInTheDocument();
    expect(screen.queryByText('Current seed')).not.toBeInTheDocument();
  });
});
