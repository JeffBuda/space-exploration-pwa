import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RouteSummary } from '@/engine/mapTypes';
import type { CelestialBody } from '@/lib/game';
import { MapDock, type MapDockProps } from './MapDock';
import type { DueDeliveries } from '@/lib/contractView';
import type { HubDockActionsProps } from './HubDockActions';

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

const BODY: CelestialBody = {
  id: 'sol-a1',
  name: 'Aster I',
  type: 'planet',
  scanned: false,
  minableElements: [],
  parentBodyId: null,
};

const HUB = (): HubDockActionsProps => ({
  onGoToBody: vi.fn(),
  onClearSelection: vi.fn(),
  onOpenSpaceport: vi.fn(),
});

const DUE = (count = 2, payoutCredits = 340): DueDeliveries => ({
  count,
  payoutCredits,
  onDeliver: vi.fn(),
});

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
  render(<MapDock route={route} tier="system" {...rest} />);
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

  it('shows no course bar while nothing is charted, not even disabled buttons', () => {
    renderDock({ summary: NO_COURSE, hasCourse: false });
    expect(screen.queryByRole('button', { name: 'Set course' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Begin Transit' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('route-action-dock')).not.toBeInTheDocument();
  });

  it.each(['sector', 'nav', 'system', 'deep'] as const)(
    'shows no course bar at the %s tier without a course',
    (tier) => {
      renderDock({ summary: NO_COURSE, hasCourse: false }, { tier });
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    }
  );

  it('renders an empty, marked root when there is nothing to offer, so the shell folds the strip', () => {
    renderDock({ summary: NO_COURSE, hasCourse: false });
    const dock = screen.getByTestId('map-dock');
    expect(dock).toBeEmptyDOMElement();
    expect(dock).toHaveAttribute('data-empty-dock');
  });

  it('keeps Set course and Clear live for a stored course whose legs do not resolve', () => {
    renderDock({ summary: NO_COURSE, hasCourse: true });
    expect(screen.getByRole('button', { name: 'Set course' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Clear' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Begin Transit' })).toBeDisabled();
  });

  it('omits Begin Transit where warp is not allowed', () => {
    renderDock({ warpAvailable: false });
    expect(screen.queryByRole('button', { name: 'Begin Transit' })).not.toBeInTheDocument();
  });

  it('collapses to one row at the deep tier: a Clear icon and Begin Transit, no Set course', async () => {
    const route = renderDock({}, { tier: 'deep' });
    expect(screen.queryByRole('button', { name: 'Set course' })).not.toBeInTheDocument();
    const clear = screen.getByRole('button', { name: 'Clear' });
    const begin = screen.getByRole('button', { name: 'Begin Transit' });
    expect(clear).toHaveTextContent('');
    expect(clear).toHaveAttribute('title', 'Clear course');
    expect(clear.parentElement).toBe(begin.parentElement);
    expect(clear.parentElement?.querySelectorAll('button')).toHaveLength(2);
    await userEvent.click(clear);
    await userEvent.click(begin);
    expect(route.onClearRoute).toHaveBeenCalledTimes(1);
    expect(route.onEngageWarp).toHaveBeenCalledTimes(1);
  });

  it('keeps the deep Clear icon a square touch target of at least 44px', () => {
    renderDock({}, { tier: 'deep' });
    const clear = screen.getByRole('button', { name: 'Clear' });
    expect(clear.className).toContain('min-h-[44px]');
    expect(clear.className).toContain('min-w-12');
    expect(clear).toHaveAttribute('data-icon', 'true');
  });

  it('keeps Begin Transit the only primary CTA in the deep row', () => {
    renderDock({}, { tier: 'deep' });
    expect(primaries().map((b) => b.textContent)).toEqual(['Begin Transit']);
  });

  it('shows the full bar above the deep tier', () => {
    renderDock({}, { tier: 'nav' });
    expect(screen.getByRole('button', { name: 'Set course' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear' })).toHaveTextContent('Clear');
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

  it('offers no hub actions away from a hub', () => {
    renderDock();
    expect(screen.queryByRole('button', { name: /Back to Spaceport/ })).not.toBeInTheDocument();
    expect(screen.queryByTestId('hub-dock-actions')).not.toBeInTheDocument();
  });
});

describe('MapDock at a hub', () => {
  it('keeps the hub actions away until the map shows orbits', () => {
    renderDock({}, { hub: HUB(), tier: 'nav' });
    expect(screen.queryByRole('button', { name: /Back to Spaceport/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Begin Transit' })).toBeInTheDocument();
  });

  it.each(['system', 'deep'] as const)('shows Back to Spaceport at the %s tier', async (tier) => {
    const hub = HUB();
    renderDock({}, { hub, tier });
    const port = screen.getByRole('button', { name: /Back to Spaceport/ });
    expect(port.className).toContain('bg-secondary');
    await userEvent.click(port);
    expect(hub.onOpenSpaceport).toHaveBeenCalledTimes(1);
  });

  it('omits Back to Spaceport where the system has no port', () => {
    renderDock({}, { hub: { ...HUB(), onOpenSpaceport: undefined } });
    expect(screen.queryByRole('button', { name: /Back to Spaceport/ })).not.toBeInTheDocument();
  });

  it('makes the picked body’s Scan CTA the one primary and demotes Begin Transit', async () => {
    const hub = { ...HUB(), selectedBody: BODY };
    renderDock({}, { hub });
    expect(primaries().map((b) => b.textContent?.trim())).toEqual(['Scan Aster I']);
    await userEvent.click(screen.getByRole('button', { name: 'Scan Aster I' }));
    expect(hub.onGoToBody).toHaveBeenCalledWith(BODY);
  });

  it('says Go to once the picked body is scanned', () => {
    renderDock({}, { hub: { ...HUB(), selectedBody: { ...BODY, scanned: true } } });
    expect(screen.getByRole('button', { name: 'Go to Aster I' })).toBeInTheDocument();
  });

  it('clears the pick from the card', async () => {
    const hub = { ...HUB(), selectedBody: BODY };
    renderDock({}, { hub });
    await userEvent.click(screen.getByRole('button', { name: 'Deselect Aster I' }));
    expect(hub.onClearSelection).toHaveBeenCalledTimes(1);
  });

  it('shows no delivery cue, tray or toggle while nothing is due', () => {
    renderDock({}, { hub: HUB() });
    expect(screen.queryByRole('button', { name: /^Deliver/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Probes/ })).not.toBeInTheDocument();
    expect(screen.queryByTestId('hub-tools-tray')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Launch Probe' })).not.toBeInTheDocument();
  });

  it('shows one Deliver cue with the count and the payout while deliveries are due', async () => {
    const dueDeliveries = DUE();
    renderDock({}, { hub: { ...HUB(), dueDeliveries } });
    const cue = screen.getByRole('button', { name: 'Deliver 2 · +340 CR' });
    expect(screen.getAllByRole('button', { name: /^Deliver/ })).toHaveLength(1);
    await userEvent.click(cue);
    expect(dueDeliveries.onDeliver).toHaveBeenCalledTimes(1);
  });

  it('keeps the cue beside Back to Spaceport in the one row, secondary like it', () => {
    renderDock({}, { hub: { ...HUB(), dueDeliveries: DUE(1, 95) } });
    const cue = screen.getByRole('button', { name: 'Deliver 1 · +95 CR' });
    const port = screen.getByRole('button', { name: /Back to Spaceport/ });
    expect(cue.parentElement).toBe(port.parentElement);
    expect(cue.className).toContain('bg-secondary');
    expect(primaries().map((b) => b.textContent?.trim())).toEqual(['Begin Transit']);
  });

  it('offers the cue alone, full width, where the system has no spaceport', () => {
    renderDock({}, { hub: { ...HUB(), onOpenSpaceport: undefined, dueDeliveries: DUE() } });
    expect(screen.getByRole('button', { name: /^Deliver 2/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Back to Spaceport/ })).not.toBeInTheDocument();
  });

  it('renders nothing for the hub with no port, nothing due and nothing picked', () => {
    renderDock({}, { hub: { ...HUB(), onOpenSpaceport: undefined } });
    expect(screen.queryByTestId('hub-dock-actions')).not.toBeInTheDocument();
  });

  it('offers the suggested step as the one primary when nothing else is', async () => {
    const onPress = vi.fn();
    renderDock(
      { summary: NO_COURSE, hasCourse: false },
      { suggestion: { label: 'Scan Aster I', onPress } }
    );
    const highlighted = primaries().filter((b) => !(b as HTMLButtonElement).disabled);
    expect(highlighted.map((b) => b.textContent)).toEqual(['Scan Aster I']);
    await userEvent.click(screen.getByRole('button', { name: 'Scan Aster I' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('drops the suggested step once a course is plotted or the system needs a scan', () => {
    const suggestion = { label: 'Scan Aster I', onPress: vi.fn() };
    const { unmount } = render(
      <MapDock
        route={{
          summary: COURSE,
          hasCourse: true,
          warpAvailable: true,
          currentEnergy: 50,
          maxEnergy: 100,
          needsScan: false,
          onSaveCourse: vi.fn(),
          onClearRoute: vi.fn(),
          onEngageWarp: vi.fn(),
        }}
        tier="deep"
        suggestion={suggestion}
      />
    );
    expect(screen.queryByRole('button', { name: 'Scan Aster I' })).not.toBeInTheDocument();
    unmount();
    renderDock({ summary: NO_COURSE, hasCourse: false, needsScan: true }, { suggestion });
    expect(screen.queryByRole('button', { name: 'Scan Aster I' })).not.toBeInTheDocument();
  });
});
