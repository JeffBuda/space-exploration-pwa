import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ObjectiveStrip } from './ObjectiveStrip';

describe('ObjectiveStrip', () => {
  it('opens the elaboration instead of navigating when the step has somewhere to go', async () => {
    const onPress = vi.fn();
    const onExplain = vi.fn();
    render(
      <ObjectiveStrip
        title="Scan Cantor b"
        detail="New: Fe"
        onPress={onPress}
        onExplain={onExplain}
      />
    );
    const strip = screen.getByRole('button', { name: 'Next: Scan Cantor b. New: Fe' });
    expect(strip).toHaveTextContent('NEXT');
    await userEvent.click(strip);
    expect(onExplain).toHaveBeenCalledTimes(1);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('still navigates on click when no explanation handler is given', async () => {
    const onPress = vi.fn();
    render(<ObjectiveStrip title="Scan Cantor b" detail="New: Fe" onPress={onPress} />);
    const strip = screen.getByRole('button', { name: 'Next: Scan Cantor b. New: Fe' });
    await userEvent.click(strip);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('is a plain note when the step is done from the dock', () => {
    render(<ObjectiveStrip title="Arriving at Kepler" detail="12s left" />);
    expect(screen.getByRole('note', { name: 'Next step' })).toHaveTextContent('Arriving at Kepler');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('can be made inert while an overlay covers it', () => {
    render(<ObjectiveStrip title="Scan" detail="New: Fe" onPress={vi.fn()} inert />);
    expect(screen.getByTestId('objective-strip')).toHaveAttribute('inert');
  });
});
