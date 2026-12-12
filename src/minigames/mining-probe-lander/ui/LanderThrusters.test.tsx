import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LanderThrusters } from './LanderThrusters';

const IDLE = { left: 0, right: 0, up: 0 } as const;

describe('LanderThrusters', () => {
  it('holds a thruster on pointer down and releases it on up, leave and cancel', () => {
    const onHold = vi.fn();
    render(<LanderThrusters thrust={IDLE} disabled={false} onHold={onHold} />);
    const main = screen.getByRole('button', { name: 'Main thrust thruster (hold)' });
    fireEvent.pointerDown(main);
    fireEvent.pointerUp(main);
    fireEvent.pointerLeave(main);
    fireEvent.pointerCancel(main);
    expect(onHold.mock.calls).toEqual([
      ['up', true],
      ['up', false],
      ['up', false],
      ['up', false],
    ]);
  });

  it('marks the held thrusters as pressed and blocks the context menu', () => {
    render(<LanderThrusters thrust={{ ...IDLE, left: 1 }} disabled={false} onHold={vi.fn()} />);
    const left = screen.getByRole('button', { name: 'Left thruster (hold)' });
    expect(left).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Right thruster (hold)' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    expect(fireEvent.contextMenu(left)).toBe(false);
  });

  it('disables every thruster while the probe is not flying', () => {
    render(<LanderThrusters thrust={IDLE} disabled onHold={vi.fn()} />);
    screen.getAllByRole('button').forEach((button) => {
      expect(button).toBeDisabled();
    });
  });
});
