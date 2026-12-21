import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ModalSheet } from './ModalSheet';

describe('ModalSheet', () => {
  it('takeover fills the screen instead of floating as a dialog', () => {
    render(<ModalSheet open variant="takeover" title="Big moment" />);
    const cls = screen.getByRole('dialog').className;
    expect(cls).toContain('h-dvh');
    expect(cls).not.toContain('max-w-md');
  });

  it('takeover pins its footer CTA to the bottom with generous vertical padding', () => {
    render(
      <ModalSheet
        open
        variant="takeover"
        title="New element discovered"
        primaryActionLabel="Keep mining"
        secondaryActionLabel="View Codex"
      >
        <p>Reward</p>
      </ModalSheet>
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog.className).toContain('flex-col');
    const keepMining = screen.getByRole('button', { name: 'Keep mining' });
    expect(keepMining.parentElement?.className).toContain('mt-auto');
    expect(dialog.textContent).toContain('Reward');
  });

  it('centered floats mid-screen with a gutter and a dynamic-viewport height cap', () => {
    render(<ModalSheet open variant="centered" title="Report" />);
    const cls = screen.getByRole('dialog').className;
    expect(cls).toContain('top-1/2');
    expect(cls).toContain('max-h-[85dvh]');
    expect(cls).toContain('w-[calc(100%_-_2rem)]');
    expect(cls).not.toContain('max-h-[90vh]');
    expect(cls).not.toContain('w-full');
  });

  it('adaptive is a bottom sheet on phones and a centered dialog from sm up', () => {
    render(<ModalSheet open variant="adaptive" title="Departure" />);
    const cls = screen.getByRole('dialog').className;
    expect(cls).toContain('bottom-0');
    expect(cls).toContain('pb-[calc(1.5rem_+_var(--sab))]');
    expect(cls).toContain('max-h-[85dvh]');
    expect(cls).toContain('sm:top-1/2');
    expect(cls).toContain('sm:max-w-md');
  });

  it('renders exactly one Close button (the built-in), none when explicitDismiss', () => {
    const { rerender } = render(<ModalSheet open title="One close" />);
    expect(screen.getAllByRole('button', { name: 'Close' })).toHaveLength(1);
    rerender(<ModalSheet open explicitDismiss title="No close" />);
    expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
  });

  it('sheet docks to the bottom edge with home-indicator safe-area padding', () => {
    render(<ModalSheet open variant="sheet" title="Sheet" />);
    const cls = screen.getByRole('dialog').className;
    expect(cls).toContain('bottom-0');
    expect(cls).toContain('pb-[calc(1.5rem_+_var(--sab))]');
  });

  it('footerActions=false hides the Confirm/Cancel footer', () => {
    render(<ModalSheet open footerActions={false} title="No footer" />);
    expect(screen.queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
  });

  it('stacks footer buttons on phones with a generous vertical gap so their focus rings do not touch', () => {
    render(<ModalSheet open primaryActionLabel="Resume" secondaryActionLabel="Next move" />);
    expect(screen.getByRole('button', { name: 'Resume' }).parentElement).toHaveClass('gap-y-4');
  });

  it('renders title and description when provided', () => {
    render(<ModalSheet open={true} title="Test Title" description="Test Description" />);
    expect(screen.getByRole('heading', { name: 'Test Title' })).toBeInTheDocument();
    expect(screen.getByText('Test Description')).toBeInTheDocument();
  });

  it('does not render title/description when not provided', () => {
    render(<ModalSheet open={true} />);
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(screen.queryByText('Test Description')).not.toBeInTheDocument();
  });

  it('renders children content', () => {
    render(
      <ModalSheet open={true}>
        <div>Modal Content</div>
      </ModalSheet>
    );
    expect(screen.getByText('Modal Content')).toBeInTheDocument();
  });

  it('calls onPrimaryAction when primary button is clicked', async () => {
    const onPrimaryAction = vi.fn();
    render(
      <ModalSheet open={true} primaryActionLabel="Confirm" onPrimaryAction={onPrimaryAction} />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(onPrimaryAction).toHaveBeenCalledTimes(1);
  });

  it('calls onSecondaryAction when secondary button is clicked', async () => {
    const onSecondaryAction = vi.fn();
    render(
      <ModalSheet open={true} secondaryActionLabel="Cancel" onSecondaryAction={onSecondaryAction} />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onSecondaryAction).toHaveBeenCalledTimes(1);
  });

  it('disables the primary button when primaryActionDisabled is set', async () => {
    const onPrimaryAction = vi.fn();
    render(
      <ModalSheet
        open={true}
        primaryActionLabel="Buy"
        primaryActionDisabled
        onPrimaryAction={onPrimaryAction}
      />
    );
    const buy = screen.getByRole('button', { name: 'Buy' });
    expect(buy).toBeDisabled();
    await userEvent.click(buy);
    expect(onPrimaryAction).not.toHaveBeenCalled();
  });

  it('does not render primary button when primaryActionLabel is empty string', () => {
    render(<ModalSheet open={true} primaryActionLabel="" onPrimaryAction={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /confirm/i })).not.toBeInTheDocument();
  });

  it('does not render secondary button when secondaryActionLabel is empty string', () => {
    render(<ModalSheet open={true} secondaryActionLabel="" onSecondaryAction={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();
  });

  it('uses default labels when not provided', () => {
    render(<ModalSheet open={true} onPrimaryAction={vi.fn()} onSecondaryAction={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  });

  it('calls onOpenChange with false when header close button is clicked (explicitDismiss=false)', async () => {
    const onOpenChange = vi.fn();
    render(<ModalSheet open={true} onOpenChange={onOpenChange} explicitDismiss={false} />);
    // Header close button is the one with rounded-sm class and X icon
    const closeButtons = screen.getAllByRole('button', { name: /close/i });
    // The header close button is the first one (in the DialogHeader)
    await userEvent.click(closeButtons[0]);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('does not render any close button when explicitDismiss=true', () => {
    render(<ModalSheet open={true} explicitDismiss={true} />);
    // The single built-in Close is suppressed too: explicit-dismiss sheets own their exit.
    expect(screen.queryAllByRole('button', { name: /close/i })).toHaveLength(0);
  });

  it('applies custom className to DialogOverlay', () => {
    render(<ModalSheet open={true} className="custom-class" />);
    // The className is applied to the overlay which renders via Portal to document.body
    const overlay = document.body.querySelector('[class*="custom-class"]');
    expect(overlay).toBeInTheDocument();
  });

  it('renders overlay when open', () => {
    render(<ModalSheet open={true} />);
    // The overlay has a fixed inset-0 style with bg-black/80
    const overlay = document.querySelector('[class*="fixed inset-0 z-50 bg-black/80"]');
    expect(overlay).toBeInTheDocument();
  });
});
