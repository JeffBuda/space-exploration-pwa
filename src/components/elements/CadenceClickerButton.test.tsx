import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CadenceClickerButton } from './CadenceClickerButton';

describe('CadenceClickerButton', () => {
  it('forwards each tap with its skip seconds and tier, with no combo subtext', async () => {
    const onTap = vi.fn();
    render(<CadenceClickerButton onTap={onTap} />);
    const button = screen.getByRole('button', { name: /Time-Skip/ });
    await userEvent.click(button);
    await userEvent.click(button);
    await userEvent.click(button);
    expect(onTap.mock.calls).toEqual([
      [1, 0],
      [1, 1],
      [1, 2],
    ]);
    expect(screen.queryByText(/Combo:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Per tap:/)).not.toBeInTheDocument();
  });

  it('tall makes the tap target at least 72px high', () => {
    render(<CadenceClickerButton tall label="Big" />);
    expect(screen.getByRole('button', { name: /Big/ }).className).toContain('min-h-[72px]');
  });

  it('ignores taps while disabled', async () => {
    const onTap = vi.fn();
    render(<CadenceClickerButton onTap={onTap} disabled label="Locked" />);
    await userEvent.click(screen.getByRole('button', { name: /Locked/ }));
    expect(onTap).not.toHaveBeenCalled();
  });
});
