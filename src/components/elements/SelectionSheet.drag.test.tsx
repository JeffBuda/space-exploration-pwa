import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { stubPointerEvents } from '@/test/mapDom';
import { SelectionSheet } from './SelectionSheet';

beforeEach(stubPointerEvents);
afterEach(() => vi.unstubAllGlobals());

function drag(from: number, to: number) {
  const handle = screen.getByRole('button', { name: /show details|hide details/i });
  fireEvent.pointerDown(handle, { pointerId: 1, clientY: from });
  fireEvent.pointerUp(handle, { pointerId: 1, clientY: to });
  fireEvent.click(handle);
}

function renderSheet(onClose = vi.fn()) {
  render(
    <SelectionSheet title="Vega" onClose={onClose}>
      <p>2 deliveries due</p>
    </SelectionSheet>
  );
  return onClose;
}

describe('SelectionSheet handle drag', () => {
  it('opens on a drag up and the click that ends it does not close it again', () => {
    renderSheet();
    drag(300, 200);
    expect(screen.getByText('2 deliveries due')).toBeInTheDocument();
  });

  it('folds back on a drag down', () => {
    renderSheet();
    drag(300, 200);
    drag(200, 300);
    expect(screen.queryByText('2 deliveries due')).not.toBeInTheDocument();
  });

  it('closes on a drag down from the peek', () => {
    const onClose = renderSheet();
    drag(200, 300);
    expect(onClose).toHaveBeenCalledOnce();
  });
});
