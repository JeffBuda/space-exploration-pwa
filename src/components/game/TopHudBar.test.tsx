import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TopHudBar } from './TopHudBar';

describe('TopHudBar', () => {
  it('shows the screen title, credits, energy and regen label', () => {
    render(
      <TopHudBar systemName="Star System Hub" credits={250} energy={80} regenLabel="+1.0 EN/m" />
    );
    const bar = screen.getByTestId('top-hud-bar');
    expect(bar).toHaveTextContent('Star System Hub');
    expect(bar).toHaveTextContent('250');
    expect(bar).toHaveTextContent('Credits');
    expect(bar).toHaveTextContent('80');
    expect(bar).toHaveTextContent('EN');
    expect(bar).toHaveTextContent('+1.0 EN/m');
  });

  it('rounds live float energy down to whole EN and never renders a raw float', () => {
    render(<TopHudBar systemName="Traveling" credits={100} energy={45.311066666666775} />);
    const bar = screen.getByTestId('top-hud-bar');
    expect(bar).toHaveTextContent('45');
    expect(bar.textContent).not.toMatch(/d+.d{3,}/);
    expect(bar.textContent).not.toContain('45.31');
  });

  it('shows the location beside the title only when it differs', () => {
    const { rerender } = render(
      <TopHudBar systemName="Orbiting Body" locationName="Sol" credits={0} energy={0} />
    );
    expect(screen.getByText('Sol')).toBeInTheDocument();
    rerender(<TopHudBar systemName="Sol" locationName="Sol" credits={0} energy={0} />);
    expect(screen.getAllByText('Sol')).toHaveLength(1);
  });

  it('renders "Origin → Destination" mid-hop and omits regen when not provided', () => {
    render(
      <TopHudBar systemName="Sol" inTransit transitTargetName="Proxima" credits={1} energy={2} />
    );
    expect(screen.getByText('Sol → Proxima')).toBeInTheDocument();
    expect(screen.queryByText(/EN\/m/)).not.toBeInTheDocument();
  });
});
