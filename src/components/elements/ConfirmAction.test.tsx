import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConfirmAction } from './ConfirmAction';

function setup(tone: 'danger' | 'default' = 'default') {
  const onConfirm = vi.fn();
  render(
    <ConfirmAction
      label="Start New Run…"
      title="Start a new run?"
      description="This erases your current save."
      confirmLabel="Start new run"
      tone={tone}
      onConfirm={onConfirm}
    />
  );
  return onConfirm;
}

describe('ConfirmAction', () => {
  it('shows only the trigger until it is tapped', () => {
    setup();
    expect(screen.getByRole('button', { name: 'Start New Run…' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens the sheet with the title and description, and does not confirm yet', async () => {
    const onConfirm = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Start New Run…' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Start a new run?')).toBeInTheDocument();
    expect(screen.getByText('This erases your current save.')).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('Cancel closes the sheet without confirming', async () => {
    const onConfirm = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Start New Run…' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('Escape closes the sheet without confirming', async () => {
    const onConfirm = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Start New Run…' }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('confirming fires onConfirm exactly once and closes the sheet', async () => {
    const onConfirm = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Start New Run…' }));
    await userEvent.click(screen.getByRole('button', { name: 'Start new run' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('the danger tone adds an irreversibility warning', async () => {
    setup('danger');
    await userEvent.click(screen.getByRole('button', { name: 'Start New Run…' }));
    expect(screen.getByText('This cannot be undone.')).toBeInTheDocument();
  });

  it('a disabled trigger cannot open the sheet, and carries its accessible name', async () => {
    render(
      <ConfirmAction
        label="Pay"
        ariaLabel="Pay balance of 100 credits"
        disabled
        title="Pay?"
        description="Settles the loan."
        confirmLabel="Pay"
        onConfirm={vi.fn()}
      />
    );
    const trigger = screen.getByRole('button', { name: 'Pay balance of 100 credits' });
    expect(trigger).toBeDisabled();
    await userEvent.click(trigger);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
