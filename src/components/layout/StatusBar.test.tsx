import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StatusBar } from './StatusBar';

describe('StatusBar', () => {
  it('renders system name', () => {
    render(<StatusBar systemName="Sol" credits={100} energy={50} maxEnergy={100} />);
    expect(screen.getByText('Sol')).toBeInTheDocument();
  });

  it('renders credits with CR label', () => {
    render(<StatusBar systemName="Sol" credits={1234} energy={50} maxEnergy={100} />);
    expect(screen.getByText('1,234')).toBeInTheDocument();
    expect(screen.getByText('CR')).toBeInTheDocument();
  });

  it('renders energy with EN label', () => {
    render(<StatusBar systemName="Sol" credits={100} energy={75} maxEnergy={100} />);
    expect(screen.getByText('75 / 100')).toBeInTheDocument();
    expect(screen.getByText('EN')).toBeInTheDocument();
  });

  it('renders default regen label when not provided', () => {
    render(<StatusBar systemName="Sol" credits={100} energy={50} maxEnergy={100} />);
    expect(screen.getByText('+1.0 EN/m')).toBeInTheDocument();
  });

  it('renders custom regen label when provided', () => {
    render(
      <StatusBar
        systemName="Sol"
        credits={100}
        energy={50}
        maxEnergy={100}
        regenLabel="+2.5 EN/m (Mining)"
      />
    );
    expect(screen.getByText('+2.5 EN/m (Mining)')).toBeInTheDocument();
  });

  it('does not render regen label when empty string provided', () => {
    render(<StatusBar systemName="Sol" credits={100} energy={50} maxEnergy={100} regenLabel="" />);
    expect(screen.queryByText('EN/m')).not.toBeInTheDocument();
  });

  it('renders system name with truncation class', () => {
    const { container } = render(
      <StatusBar
        systemName="Very Long System Name That Should Truncate"
        credits={100}
        energy={50}
        maxEnergy={100}
      />
    );
    const systemNameElement = container.querySelector('.truncate');
    expect(systemNameElement).toBeInTheDocument();
    expect(systemNameElement).toHaveTextContent('Very Long System Name That Should Truncate');
  });

  it('uses StatusBadge with default tone classes for credits display', () => {
    render(<StatusBar systemName="Sol" credits={100} energy={50} maxEnergy={100} />);
    // StatusBadge with tone="default" has bg-primary text-primary-foreground classes
    const creditBadge = screen.getByText('100').closest('.bg-primary');
    expect(creditBadge).toBeInTheDocument();
  });

  it('uses StatusBadge with default tone classes for energy display', () => {
    render(<StatusBar systemName="Sol" credits={100} energy={50} maxEnergy={100} />);
    const energyBadge = screen.getByText('50 / 100').closest('.bg-primary');
    expect(energyBadge).toBeInTheDocument();
  });

  it('uses StatusBadge with secondary tone classes for regen', () => {
    render(<StatusBar systemName="Sol" credits={100} energy={50} maxEnergy={100} />);
    const regenBadge = screen.getByText('+1.0 EN/m').closest('.bg-secondary');
    expect(regenBadge).toBeInTheDocument();
  });

  it('applies safe area inset top padding via Tailwind class', () => {
    const { container } = render(
      <StatusBar systemName="Sol" credits={100} energy={50} maxEnergy={100} />
    );
    // pt-[var(--sat)] is a Tailwind arbitrary value class
    const statusBar = container.querySelector('.pt-\\[var\\(--sat\\)\\]');
    // In jsdom, the class might not be applied, so check for the container div
    const rootDiv = container.firstChild as HTMLElement;
    expect(rootDiv).toHaveClass('pt-[var(--sat)]');
  });

  it('applies border and background classes', () => {
    const { container } = render(
      <StatusBar systemName="Sol" credits={100} energy={50} maxEnergy={100} />
    );
    const statusBar = container.querySelector('.border-b.border-border.bg-background\\/80');
    expect(statusBar).toBeInTheDocument();
  });

  it('formats large credit numbers with locale separators', () => {
    render(<StatusBar systemName="Sol" credits={1000000} energy={50} maxEnergy={100} />);
    expect(screen.getByText('1,000,000')).toBeInTheDocument();
  });

  it('renders zero values correctly', () => {
    render(<StatusBar systemName="Sol" credits={0} energy={0} maxEnergy={100} />);
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.getByText('0 / 100')).toBeInTheDocument();
  });
});
