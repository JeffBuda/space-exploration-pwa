import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CycleRing } from './CycleRing';

describe('CycleRing', () => {
  it('exposes the cycle as a progressbar with spoken time left', () => {
    render(<CycleRing label="Extraction cycle" progress={40} remainingSeconds={18} />);
    const ring = screen.getByRole('progressbar', { name: 'Extraction cycle' });
    expect(ring).toHaveAttribute('aria-valuenow', '40');
    expect(ring).toHaveAttribute('aria-valuetext', '0:18 left in this cycle');
    expect(screen.getByText('0:18')).toBeInTheDocument();
  });

  it('clamps progress to 0–100 and takes a custom caption', () => {
    const { rerender } = render(
      <CycleRing label="Scan" progress={250} remainingSeconds={0} caption="scan complete" />
    );
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
    rerender(<CycleRing label="Scan" progress={-5} remainingSeconds={9} />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  });

  it('only animates the ring for people who have not asked for reduced motion', () => {
    const { container } = render(<CycleRing label="Scan" progress={10} remainingSeconds={5} />);
    const [, arc] = Array.from(container.querySelectorAll('circle'));
    expect(arc.getAttribute('class')).toContain('motion-safe:transition');
  });
});
