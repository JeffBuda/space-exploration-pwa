import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ShipFocusButton } from './ShipFocusButton';

describe('ShipFocusButton', () => {
  it('says re-centre while the ship is off centre, and presses', async () => {
    const onPress = vi.fn();
    render(<ShipFocusButton step="recenter" onPress={onPress} />);
    const button = screen.getByRole('button', { name: 'Re-center Ship' });
    expect(button).toHaveAttribute('data-step', 'recenter');
    expect(button).toHaveAttribute('title', 'Re-center Ship');
    await userEvent.click(button);
    expect(onPress).toHaveBeenCalledOnce();
  });

  it('says zoom to system orbit once the ship is centred', async () => {
    const onPress = vi.fn();
    render(<ShipFocusButton step="orbit" onPress={onPress} floating />);
    const button = screen.getByRole('button', { name: 'Zoom to system orbit' });
    expect(button).toBeEnabled();
    await userEvent.click(button);
    expect(onPress).toHaveBeenCalledOnce();
  });

  it('rests, dimmed and named, when there is nothing left to do', async () => {
    const onPress = vi.fn();
    render(<ShipFocusButton step="locked" onPress={onPress} />);
    const button = screen.getByRole('button', { name: 'Ship centered' });
    expect(button).toBeDisabled();
    await userEvent.click(button);
    expect(onPress).not.toHaveBeenCalled();
  });
});
