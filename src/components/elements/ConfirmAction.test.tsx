import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConfirmAction } from './ConfirmAction';

function setup(tone: 'danger' | 'default' = 'default') {
  const onConfirm = vi.fn();
  render(
    <ConfirmAction
      label="Emergency drop…"
      title="Emergency drop?"
      description="Return to Sol?"
      confirmLabel="Drop out"
      tone={tone}
      onConfirm={onConfirm}
    />
  );
  return onConfirm;
}

describe('ConfirmAction', () => {
  it('shows only the trigger until it is tapped', () => {
    setup();
    expect(screen.getByRole('button', { name: 'Emergency drop…' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens the sheet with the title and description, and does not confirm yet', async () => {
    const onConfirm = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Emergency drop…' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Emergency drop?')).toBeInTheDocument();
    expect(screen.getByText('Return to Sol?')).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('Cancel closes the sheet without confirming', async () => {
    const onConfirm = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Emergency drop…' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('Escape closes the sheet without confirming', async () => {
    const onConfirm = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Emergency drop…' }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('confirming fires onConfirm exactly once and closes the sheet', async () => {
    const onConfirm = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Emergency drop…' }));
    await userEvent.click(screen.getByRole('button', { name: 'Drop out' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('the danger tone adds an irreversibility warning', async () => {
    setup('danger');
    await userEvent.click(screen.getByRole('button', { name: 'Emergency drop…' }));
    expect(screen.getByText('This cannot be undone.')).toBeInTheDocument();
  });
});
