import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { LaneProgress } from './LaneProgress';

describe('LaneProgress', () => {
  it('names both ends and exposes the lane as a progressbar', () => {
    render(<LaneProgress label="Warp progress" fromName="Sol" toName="Kepler" progress={40} />);
    expect(screen.getByRole('progressbar', { name: 'Warp progress' })).toBeInTheDocument();
    expect(screen.getByText('● Sol')).toBeInTheDocument();
    expect(screen.getByText('○ Kepler')).toBeInTheDocument();
  });

  it('places the ship at the progress point and clamps out-of-range values', () => {
    const { container, rerender } = render(
      <LaneProgress label="Warp progress" fromName="A" toName="B" progress={40} />
    );
    expect(container.querySelector('svg')).toHaveStyle({ left: '40%' });
    rerender(<LaneProgress label="Warp progress" fromName="A" toName="B" progress={180} />);
    expect(container.querySelector('svg')).toHaveStyle({ left: '100%' });
  });
});
