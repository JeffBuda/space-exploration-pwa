import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ProgressMeter } from './ProgressMeter';

function fillTransform(): string {
  const indicator = screen.getByRole('progressbar').firstElementChild as HTMLElement;
  return indicator.style.transform;
}

describe('ProgressMeter', () => {
  it('quantizes sub-percent changes so the fill only repaints on whole percents', () => {
    const { rerender } = render(<ProgressMeter value={40.2} label="Cycle" />);
    const first = fillTransform();
    rerender(<ProgressMeter value={40.4} label="Cycle" />);
    expect(fillTransform()).toBe(first);
    rerender(<ProgressMeter value={41} label="Cycle" />);
    expect(fillTransform()).not.toBe(first);
  });

  it('never animates the fill with a CSS transition (it restarts every tick and flickers)', () => {
    render(<ProgressMeter value={50} label="Warp" accelerateTail />);
    const indicator = screen.getByRole('progressbar').firstElementChild as HTMLElement;
    expect(indicator.className).not.toMatch(/transition/);
    expect(screen.getByRole('progressbar').className).not.toMatch(/transition/);
  });

  it('colors the fill with the status tone and defaults to the action color', () => {
    const { rerender } = render(<ProgressMeter value={50} ariaLabel="p" tone="danger" />);
    const indicator = () => screen.getByRole('progressbar').firstElementChild as HTMLElement;
    expect(indicator().className).toContain('bg-danger');
    expect(indicator().className).not.toContain('bg-primary');
    rerender(<ProgressMeter value={50} ariaLabel="p" />);
    expect(indicator().className).toContain('bg-primary');
  });

  it('accelerates the tail and clamps out-of-range values', () => {
    const { rerender } = render(<ProgressMeter value={90} accelerateTail ariaLabel="p" />);
    expect(fillTransform()).toBe('translateX(-5%)');
    rerender(<ProgressMeter value={250} ariaLabel="p" />);
    expect(fillTransform()).toBe('translateX(-0%)');
  });
});
