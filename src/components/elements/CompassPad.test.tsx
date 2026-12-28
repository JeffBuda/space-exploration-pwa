import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CompassPad, type CompassDirection } from './CompassPad';

const ORDER: CompassDirection[] = ['NW', 'N', 'NE', 'W', 'E', 'SW', 'S', 'SE'];

describe('CompassPad', () => {
  it('lays the headings out as a compass: north on top, east on the right', () => {
    render(<CompassPad value="N" onChange={vi.fn()} />);
    const labels = screen.getAllByRole('radio').map((cell) => cell.textContent);
    expect(labels).toEqual(ORDER);
    const rect = (name: string) => screen.getByRole('radio', { name }).getBoundingClientRect();
    expect(rect('North').left).toBe(rect('South').left);
  });

  it('names every heading in full and shows the picked one as selected', () => {
    render(<CompassPad value="SE" onChange={vi.fn()} />);
    expect(screen.getByRole('radiogroup', { name: 'Heading' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Southeast' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'North' })).not.toBeChecked();
  });

  it('reports the heading that was tapped', async () => {
    const onChange = vi.fn();
    render(<CompassPad value="N" onChange={onChange} />);
    await userEvent.click(screen.getByRole('radio', { name: 'West' }));
    expect(onChange).toHaveBeenCalledWith('W');
  });

  it('does not clear the heading when the picked one is tapped again', async () => {
    const onChange = vi.fn();
    render(<CompassPad value="N" onChange={onChange} />);
    await userEvent.click(screen.getByRole('radio', { name: 'North' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('marks the headings that have a lane, in the name and with a dot', () => {
    render(<CompassPad value="N" onChange={vi.fn()} marked={['E', 'SW']} />);
    expect(screen.getByRole('radio', { name: 'East, lane ahead' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Southwest, lane ahead' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'North' })).toBeInTheDocument();
    expect(screen.getAllByTestId('compass-lane-dot')).toHaveLength(2);
  });

  it('keeps every cell a 44px touch target and shows the centre content', () => {
    render(<CompassPad value="N" onChange={vi.fn()} centre={<span>ship</span>} />);
    const cell = screen.getByRole('radio', { name: 'North' });
    expect(cell.className).toContain('min-h-[44px]');
    expect(cell.className).toContain('min-w-[44px]');
    expect(screen.getByText('ship')).toBeInTheDocument();
  });

  it('disables every heading', async () => {
    const onChange = vi.fn();
    render(<CompassPad value="N" onChange={onChange} disabled />);
    await userEvent.click(screen.getByRole('radio', { name: 'East' }));
    expect(onChange).not.toHaveBeenCalled();
  });
});
