import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SplitGroup, type SplitPane } from './SplitGroup';

const panes: readonly SplitPane[] = [
  { id: 'left', weight: 1, node: <p>L</p> },
  { id: 'right', weight: 1, node: <p>R</p> },
];

const grow = (id: string): number =>
  Number(document.querySelector<HTMLElement>(`[data-pane="${id}"]`)?.style.flexGrow);

const gripper = (): HTMLElement => screen.getByRole('button', { name: 'Test: resize left' });

/** jsdom's pointer events carry no movement, so the move is built by hand. */
function movePointer(target: HTMLElement, movementX: number): void {
  const event = new MouseEvent('pointermove', { bubbles: true });
  Object.defineProperty(event, 'pointerId', { value: 1 });
  Object.defineProperty(event, 'movementX', { value: movementX });
  act(() => {
    target.dispatchEvent(event);
  });
}

/** jsdom has no pointer capture, so the tests say whether the pointer is held. */
function holdPointer(held: boolean): void {
  Object.defineProperty(HTMLElement.prototype, 'setPointerCapture', {
    value: () => undefined,
    configurable: true,
  });
  Object.defineProperty(HTMLElement.prototype, 'hasPointerCapture', {
    value: () => held,
    configurable: true,
  });
}

describe('SplitGroup', () => {
  it('shows every pane and one gripper between each pair, sized by weight', () => {
    render(
      <SplitGroup
        direction="row"
        label="Test"
        panes={[
          { id: 'left', weight: 3, node: <p>L</p> },
          panes[1] ?? { id: 'x', weight: 1, node: null },
        ]}
      />
    );
    expect(screen.getByText('L')).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(grow('left')).toBeCloseTo(0.75);
    expect(grow('right')).toBeCloseTo(0.25);
  });

  it('arrow keys move the gripper, Shift moves it further, and the panes trade space', () => {
    render(<SplitGroup direction="row" label="Test" panes={panes} />);
    fireEvent.keyDown(gripper(), { key: 'ArrowRight' });
    expect(grow('left')).toBeCloseTo(0.52);
    fireEvent.keyDown(gripper(), { key: 'ArrowLeft', shiftKey: true });
    expect(grow('left')).toBeCloseTo(0.42);
    expect(grow('left') + grow('right')).toBeCloseTo(1);
  });

  it('uses the up and down arrows in a column and ignores other keys', () => {
    render(<SplitGroup direction="column" label="Test" panes={panes} />);
    fireEvent.keyDown(gripper(), { key: 'ArrowRight' });
    expect(grow('left')).toBeCloseTo(0.5);
    fireEvent.keyDown(gripper(), { key: 'ArrowDown' });
    expect(grow('left')).toBeCloseTo(0.52);
  });

  it('a double-click puts the panes back to their starting sizes', () => {
    render(<SplitGroup direction="row" label="Test" panes={panes} />);
    fireEvent.keyDown(gripper(), { key: 'ArrowRight', shiftKey: true });
    fireEvent.doubleClick(gripper());
    expect(grow('left')).toBeCloseTo(0.5);
  });

  it('dragging with the pointer moves the boundary by the pointer movement', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 1016, 0)
    );
    holdPointer(true);
    render(<SplitGroup direction="row" label="Test" panes={panes} />);
    fireEvent.pointerDown(gripper(), { pointerId: 1 });
    movePointer(gripper(), 100);
    expect(grow('left')).toBeCloseTo(0.6);
    vi.restoreAllMocks();
  });

  it('does nothing on pointer move when the pointer is not held', () => {
    holdPointer(false);
    render(<SplitGroup direction="row" label="Test" panes={panes} />);
    movePointer(gripper(), 100);
    expect(grow('left')).toBeCloseTo(0.5);
    vi.restoreAllMocks();
  });
});
