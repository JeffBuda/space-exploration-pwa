import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StatusBadge } from './StatusBadge';
import { SelectionSheet, type SelectionSheetProps } from './SelectionSheet';

function renderSheet(props: Partial<SelectionSheetProps> = {}) {
  const onClose = vi.fn();
  const onPress = vi.fn();
  render(
    <SelectionSheet
      title="Vega"
      subtitle="Star system · Discovered"
      badges={<StatusBadge tone="caution">Frontier</StatusBadge>}
      action={{ label: 'Chart course', ariaLabel: 'Chart course to Vega', icon: 'route', onPress }}
      onClose={onClose}
      {...props}
    >
      {props.children === undefined ? <p>2 deliveries due</p> : props.children}
    </SelectionSheet>
  );
  return { onClose, onPress };
}

describe('SelectionSheet', () => {
  it('is a region named for the target with its chips and subtitle', () => {
    renderSheet();
    const sheet = screen.getByRole('region', { name: 'Vega details' });
    expect(within(sheet).getByText('Frontier')).toBeInTheDocument();
    expect(within(sheet).getByText('Star system · Discovered')).toBeInTheDocument();
  });

  it('opens at the peek: the action shows and the details do not', () => {
    renderSheet();
    expect(screen.getByRole('button', { name: 'Chart course to Vega' })).toBeEnabled();
    expect(screen.queryByText('2 deliveries due')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show details' })).toHaveAttribute(
      'aria-expanded',
      'false'
    );
  });

  it('shows the details when the handle opens it and hides them again', async () => {
    const user = userEvent.setup();
    renderSheet();
    await user.click(screen.getByRole('button', { name: 'Show details' }));
    expect(screen.getByText('2 deliveries due')).toBeInTheDocument();
    const handle = screen.getByRole('button', { name: 'Hide details' });
    expect(handle).toHaveAttribute('aria-expanded', 'true');
    await user.click(handle);
    expect(screen.queryByText('2 deliveries due')).not.toBeInTheDocument();
  });

  it('has exactly one primary button, and pressing it runs the action', async () => {
    const user = userEvent.setup();
    const { onPress } = renderSheet();
    await user.click(screen.getByRole('button', { name: 'Chart course to Vega' }));
    expect(onPress).toHaveBeenCalledOnce();
    expect(screen.getAllByRole('button', { name: /chart course/i })).toHaveLength(1);
  });

  it('closes from its close button', async () => {
    const user = userEvent.setup();
    const { onClose } = renderSheet();
    await user.click(screen.getByRole('button', { name: 'Close Vega' }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('disables a blocked action', () => {
    renderSheet({ action: { label: 'Scan System (5 EN)', disabled: true, onPress: vi.fn() } });
    expect(screen.getByRole('button', { name: 'Scan System (5 EN)' })).toBeDisabled();
  });

  it('says why there is no action', () => {
    renderSheet({ action: undefined, note: 'No direct charted hyperlane from Sol to Vega.' });
    expect(screen.getByText('No direct charted hyperlane from Sol to Vega.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /chart course/i })).not.toBeInTheDocument();
  });

  it('keeps the note out of the way while there is an action', () => {
    renderSheet({ note: 'Stays locked.' });
    expect(screen.queryByText('Stays locked.')).not.toBeInTheDocument();
  });

  it('has no handle without details', () => {
    renderSheet({ children: null });
    expect(screen.queryByRole('button', { name: /details/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close Vega' })).toBeInTheDocument();
  });

  it('is an always-open card without a handle on desktop', () => {
    renderSheet({ placement: 'card' });
    expect(screen.getByText('2 deliveries due')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /show details|hide details/i })).toBeNull();
    expect(screen.getByTestId('selection-sheet')).toHaveAttribute('data-placement', 'card');
  });
});
