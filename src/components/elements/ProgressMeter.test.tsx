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

  it('accelerates the tail and clamps out-of-range values', () => {
    const { rerender } = render(<ProgressMeter value={90} accelerateTail ariaLabel="p" />);
    expect(fillTransform()).toBe('translateX(-5%)');
    rerender(<ProgressMeter value={250} ariaLabel="p" />);
    expect(fillTransform()).toBe('translateX(-0%)');
  });

  it('keeps the default fill on the action colour', () => {
    render(<ProgressMeter value={30} ariaLabel="p" />);
    const indicator = screen.getByRole('progressbar').firstElementChild as HTMLElement;
    expect(indicator.className).toBe('h-full w-full flex-1 bg-primary');
  });

  it.each([
    ['neutral', 'bg-muted-foreground'],
    ['action', 'bg-primary'],
    ['success', 'bg-success'],
    ['caution', 'bg-warning'],
    ['danger', 'bg-danger'],
  ] as const)('maps the %s tone to %s', (tone, className) => {
    render(<ProgressMeter value={30} ariaLabel="p" tone={tone} />);
    const indicator = screen.getByRole('progressbar').firstElementChild as HTMLElement;
    expect(indicator).toHaveClass(className);
    if (tone !== 'action') expect(indicator).not.toHaveClass('bg-primary');
  });

  it('colours the indeterminate sweep with the tone', () => {
    const { container } = render(
      <ProgressMeter value={0} indeterminate ariaLabel="p" tone="danger" />
    );
    expect(container.querySelector('.element-indeterminate-bar')).toHaveClass('bg-danger');
  });

  it('positions the zone band by percentage under the bar', () => {
    render(<ProgressMeter value={70} ariaLabel="p" zone={{ from: 60, to: 85 }} />);
    const band = screen.getByTestId('progress-zone');
    expect(band.style.left).toBe('60%');
    expect(band.style.width).toBe('25%');
    expect(band).toHaveClass('bg-success');
  });

  it('uses the zone tone when one is given', () => {
    render(<ProgressMeter value={70} ariaLabel="p" zone={{ from: 60, to: 85, tone: 'caution' }} />);
    expect(screen.getByTestId('progress-zone')).toHaveClass('bg-warning');
  });

  it('clamps the zone to 0-100 before positioning it', () => {
    const { rerender } = render(
      <ProgressMeter value={10} ariaLabel="p" zone={{ from: -20, to: 50 }} />
    );
    expect(screen.getByTestId('progress-zone').style.left).toBe('0%');
    expect(screen.getByTestId('progress-zone').style.width).toBe('50%');
    rerender(<ProgressMeter value={10} ariaLabel="p" zone={{ from: 70, to: 150 }} />);
    expect(screen.getByTestId('progress-zone').style.left).toBe('70%');
    expect(screen.getByTestId('progress-zone').style.width).toBe('30%');
  });

  it('renders no zone when to <= from, even after clamping', () => {
    const { rerender } = render(
      <ProgressMeter value={10} ariaLabel="p" zone={{ from: 80, to: 60 }} />
    );
    expect(screen.queryByTestId('progress-zone')).toBeNull();
    rerender(<ProgressMeter value={10} ariaLabel="p" zone={{ from: 120, to: 150 }} />);
    expect(screen.queryByTestId('progress-zone')).toBeNull();
  });

  it('describes the target range to assistive tech', () => {
    render(<ProgressMeter value={70} ariaLabel="p" zone={{ from: 60, to: 85 }} />);
    const description = screen.getByText('Target 60-85%');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-describedby', description.id);
  });

  it('omits the description link when there is no zone', () => {
    render(<ProgressMeter value={70} ariaLabel="p" />);
    expect(screen.getByRole('progressbar')).not.toHaveAttribute('aria-describedby');
  });

  it('shows a value label in place of the percentage, even without showValue', () => {
    render(<ProgressMeter value={40} label="Next tier: 1%" valueLabel="5m 1s" />);
    expect(screen.getByText('Next tier: 1%')).toBeInTheDocument();
    expect(screen.getByText('5m 1s')).toBeInTheDocument();
    expect(screen.queryByText('40%')).not.toBeInTheDocument();
  });

  it('prefers the value label to the percentage when both are asked for', () => {
    render(<ProgressMeter value={40} label="Next tier: 1%" showValue valueLabel="5m 1s" />);
    expect(screen.getByText('5m 1s')).toBeInTheDocument();
    expect(screen.queryByText('40%')).not.toBeInTheDocument();
  });
});
