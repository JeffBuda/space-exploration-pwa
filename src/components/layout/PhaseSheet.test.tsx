import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ActionButton } from '@/components/elements/ActionButton';
import { PhaseSheet, type PhaseSheetProps } from './PhaseSheet';

function renderSheet(props: Partial<PhaseSheetProps> = {}) {
  const onMinimizedChange = vi.fn();
  render(
    <PhaseSheet
      title="Market"
      caption="Sol"
      dock={<ActionButton>Leave</ActionButton>}
      onMinimizedChange={onMinimizedChange}
      {...props}
    >
      <p>stock</p>
    </PhaseSheet>
  );
  return { onMinimizedChange };
}

function Controlled() {
  const [minimized, setMinimized] = useState(false);
  return (
    <PhaseSheet title="Market" minimized={minimized} onMinimizedChange={setMinimized}>
      <p>stock</p>
    </PhaseSheet>
  );
}

describe('PhaseSheet', () => {
  it('is a named region holding the body and the CTA dock', () => {
    renderSheet();
    const sheet = screen.getByRole('region', { name: 'Market' });
    expect(within(sheet).getByRole('heading', { name: 'Market' })).toBeInTheDocument();
    expect(within(sheet).getByText('Sol')).toBeInTheDocument();
    expect(within(sheet).getByText('stock')).toBeInTheDocument();
    expect(within(screen.getByTestId('screen-action-dock')).getByRole('button')).toHaveTextContent(
      'Leave'
    );
  });

  it('keeps the body in its own pan-y scroller that never chains to the map', () => {
    renderSheet();
    const body = screen.getByTestId('phase-sheet-body');
    expect(body.className).toContain('overscroll-contain');
    expect(body.className).toContain('touch-pan-y');
    expect(body.className).toContain('overflow-y-auto');
  });

  it('minimizes from the header button and from a tap on the scrim', async () => {
    const { onMinimizedChange } = renderSheet();
    await userEvent.click(screen.getByRole('button', { name: 'Minimize Market' }));
    await userEvent.click(screen.getByTestId('phase-sheet-scrim'));
    expect(onMinimizedChange).toHaveBeenCalledTimes(2);
    expect(onMinimizedChange).toHaveBeenCalledWith(true);
  });

  it('folds to a peek bar that restores the sheet', async () => {
    render(<Controlled />);
    await userEvent.click(screen.getByRole('button', { name: 'Minimize Market' }));
    expect(screen.queryByTestId('phase-sheet')).not.toBeInTheDocument();
    expect(screen.queryByTestId('phase-sheet-scrim')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Open Market' }));
    expect(screen.getByTestId('phase-sheet')).toBeInTheDocument();
  });

  it('a locked sheet cannot be minimized or dismissed from the scrim', async () => {
    const { onMinimizedChange } = renderSheet({
      locked: true,
      lockLabel: 'Mining',
      minimized: true,
    });
    expect(screen.getByTestId('phase-sheet')).toHaveAttribute('data-locked', 'true');
    expect(screen.queryByRole('button', { name: /Minimize/ })).not.toBeInTheDocument();
    expect(screen.queryByTestId('phase-sheet-peek')).not.toBeInTheDocument();
    expect(screen.getByText('Mining')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('phase-sheet-scrim'));
    expect(onMinimizedChange).not.toHaveBeenCalled();
  });

  it('hides the scrim on desktop for every sheet, locked or not, so the map beside it stays live', () => {
    const { unmount } = render(<PhaseSheet title="Orbit">body</PhaseSheet>);
    expect(screen.getByTestId('phase-sheet-scrim')).toHaveClass('xl:hidden');
    unmount();
    render(
      <PhaseSheet title="Mining" locked>
        body
      </PhaseSheet>
    );
    expect(screen.getByTestId('phase-sheet-scrim')).toHaveClass('xl:hidden');
  });

  it('stops at 88% of the stage by default, and rises to just under the HUD when tall', () => {
    const { unmount } = render(<PhaseSheet title="Market">body</PhaseSheet>);
    expect(screen.getByTestId('phase-sheet')).toHaveAttribute('data-size', 'standard');
    expect(screen.getByTestId('phase-sheet')).toHaveClass('max-h-[88%]');
    unmount();
    render(
      <PhaseSheet title="Orbit" size="tall">
        body
      </PhaseSheet>
    );
    const tall = screen.getByTestId('phase-sheet');
    expect(tall).toHaveAttribute('data-size', 'tall');
    expect(tall).toHaveClass('max-h-[calc(100%-0.5rem)]');
    expect(tall).not.toHaveClass('max-h-[88%]');
    expect(tall).toHaveClass('xl:max-h-none');
  });

  it('labels a locked sheet “In progress” unless told otherwise', () => {
    renderSheet({ locked: true });
    expect(screen.getByText('In progress')).toBeInTheDocument();
  });

  it('renders without a dock when none is given', () => {
    renderSheet({ dock: undefined });
    expect(screen.queryByTestId('screen-action-dock')).not.toBeInTheDocument();
  });

  it('sizes every control for a thumb: the header button and dock buttons are 44px or taller', () => {
    renderSheet();
    expect(screen.getByRole('button', { name: 'Minimize Market' }).className).toMatch(
      /min-h-\[44px\]|h-11|h-12|size-11|min-h-11/
    );
    expect(screen.getByTestId('screen-action-dock').className).toContain('[&_button]:min-h-[48px]');
  });
});
