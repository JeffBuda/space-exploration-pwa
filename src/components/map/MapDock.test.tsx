import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RouteSummary } from '@/engine/mapTypes';
import { MapDock, type MapDockProps } from './MapDock';

const LEG = {
  legIndex: 0,
  fromNodeId: 'sol',
  toNodeId: 'aaa',
  toNodeName: 'AAA',
  distanceLY: 3,
  energyCost: 4,
  durationSeconds: 180,
};
const COURSE: RouteSummary = {
  legs: [LEG],
  totalDistanceLY: 3,
  totalEnergyCost: 4,
  totalDurationSeconds: 180,
  canAfford: true,
  energyShortfall: 0,
};
const NO_COURSE: RouteSummary = { ...COURSE, legs: [], totalEnergyCost: 0, totalDistanceLY: 0 };

function renderDock(over: Partial<MapDockProps['route']> = {}, rest: Partial<MapDockProps> = {}) {
  const route = {
    summary: COURSE,
    hasCourse: true,
    warpAvailable: true,
    currentEnergy: 50,
    maxEnergy: 100,
    needsScan: false,
    onScanSystem: vi.fn(),
    onSaveCourse: vi.fn(),
    onClearRoute: vi.fn(),
    onEngageWarp: vi.fn(),
    ...over,
  };
  render(<MapDock route={route} {...rest} />);
  return route;
}

const primaries = () =>
  screen.getAllByRole('button').filter((b) => b.className.includes('bg-primary'));

describe('MapDock', () => {
  it('runs the course from the dock: Set course, Clear and Begin Transit', async () => {
    const route = renderDock();
    await userEvent.click(screen.getByRole('button', { name: 'Set course' }));
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    await userEvent.click(screen.getByRole('button', { name: 'Begin Transit' }));
    expect(route.onSaveCourse).toHaveBeenCalledTimes(1);
    expect(route.onClearRoute).toHaveBeenCalledTimes(1);
    expect(route.onEngageWarp).toHaveBeenCalledTimes(1);
  });

  it('disables the course buttons while nothing is plotted', () => {
    renderDock({ summary: NO_COURSE, hasCourse: false });
    expect(screen.getByRole('button', { name: 'Set course' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Clear' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Begin Transit' })).toBeDisabled();
  });

  it('keeps Set course and Clear live for a stored course whose legs do not resolve', () => {
    renderDock({ summary: NO_COURSE, hasCourse: true });
    expect(screen.getByRole('button', { name: 'Set course' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Begin Transit' })).toBeDisabled();
  });

  it('omits Begin Transit where warp is not allowed', () => {
    renderDock({ warpAvailable: false });
    expect(screen.queryByRole('button', { name: 'Begin Transit' })).not.toBeInTheDocument();
  });

  it('Begin Transit is the only primary CTA once the system is scanned', () => {
    renderDock();
    expect(primaries().map((b) => b.textContent)).toEqual(['Begin Transit']);
  });

  it('Scan System is the only primary CTA at an unscanned system, with Begin Transit demoted', async () => {
    const route = renderDock({ needsScan: true });
    expect(primaries().map((b) => b.textContent)).toEqual(['Scan System (5 EN)']);
    await userEvent.click(screen.getByRole('button', { name: 'Scan System (5 EN)' }));
    expect(route.onScanSystem).toHaveBeenCalledTimes(1);
  });

  it('shows only Scan System at an unscanned system with nothing plotted', () => {
    renderDock({ needsScan: true, hasCourse: false, summary: NO_COURSE });
    expect(screen.queryByRole('button', { name: 'Set course' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Scan System (5 EN)' })).toBeEnabled();
  });

  it('explains a short scan and disables it', () => {
    renderDock({ needsScan: true, currentEnergy: 4, hasCourse: false, summary: NO_COURSE });
    expect(screen.getByText(/Not enough energy to scan/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Scan System (5 EN)' })).toBeDisabled();
  });

  it('disables Begin Transit and names the shortfall without raw floats', () => {
    renderDock({ summary: { ...COURSE, canAfford: false, energyShortfall: 2.4000000000000004 } });
    expect(screen.getByRole('button', { name: 'Begin Transit' })).toBeDisabled();
    const hint = screen.getByText(/Insufficient Energy \(Need 3 EN/);
    expect(hint.textContent).not.toMatch(/\d+\.\d{2,}/);
  });

  it('puts Inspect System and Back to Spaceport beside each other as secondary actions', async () => {
    const onInspectSystem = vi.fn();
    const onOpenSpaceport = vi.fn();
    renderDock({}, { onInspectSystem, onOpenSpaceport });
    const inspect = screen.getByRole('button', { name: /Inspect System/ });
    const port = screen.getByRole('button', { name: /Back to Spaceport/ });
    expect(inspect.className).toContain('bg-secondary');
    expect(port.className).toContain('bg-secondary');
    await userEvent.click(inspect);
    await userEvent.click(port);
    expect(onInspectSystem).toHaveBeenCalledTimes(1);
    expect(onOpenSpaceport).toHaveBeenCalledTimes(1);
  });

  it('omits the lateral row when neither action exists', () => {
    renderDock();
    expect(screen.queryByRole('button', { name: /Inspect System/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Back to Spaceport/ })).not.toBeInTheDocument();
  });
});
