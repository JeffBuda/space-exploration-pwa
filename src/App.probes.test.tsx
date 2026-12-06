/**
 * Unmanned probes end to end through the App shell (jsdom): buying at a Spaceport,
 * launching from the hub and the Nav tab, the retirement report in the help slot (and
 * its dismissal restoring the normal help text), and probes flying on live ticks.
 */
import { useReducer } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  createInitialGameState,
  gameReducer,
  type GameAction,
  type GameState,
} from '@/engine/gameStateMachine';
import type { RetiredProbeNotice } from '@/engine/probe.types';
import { deepFreeze } from '@/test/deepFreeze';

vi.mock('@/hooks/usePersistentGame', () => ({ usePersistentGame: vi.fn() }));

import { usePersistentGame } from '@/hooks/usePersistentGame';
import { App } from '@/App';

const WORLD = createInitialGameState('test-seed');

const NOTICE: RetiredProbeNotice = {
  id: 'retired-p1',
  tierId: 'survey',
  direction: 'NE',
  systemsRevealedCount: 3,
  lastSystemId: 'x',
  lastSystemName: 'Kepler',
  reason: 'out_of_range',
};

const DIRECTIONS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

function isLaunchable(direction: (typeof DIRECTIONS)[number]): boolean {
  const ready: GameState = {
    ...WORLD,
    gamePhase: 'STAR_SYSTEM_HUB',
    probes: { recon: 1, survey: 1 },
  };
  const next = gameReducer(ready, {
    type: 'LAUNCH_PROBE',
    payload: { tierId: 'recon', direction },
  });
  return next.activeProbes.length === 1;
}

function launchableHeading(): (typeof DIRECTIONS)[number] {
  const heading = DIRECTIONS.find(isLaunchable);
  if (!heading) throw new Error('test setup: no launchable heading from Sol');
  return heading;
}

const REPORT = 'Survey Probe (NE) lost contact at Kepler after mapping 3 systems.';

function persistentGame(state: GameState, dispatch: (action: GameAction) => void) {
  return {
    state,
    dispatch,
    hydrated: true,
    welcomeBack: null,
    acknowledgeWelcomeBack: vi.fn(),
    exportSave: () => '{}',
    importSave: () => false,
    getLogSnapshotSync: () => ({ entries: [], errors: [], initialSnapshot: null }),
    copyLogs: vi.fn(),
    copyError: vi.fn(),
    getDiagnosticBundle: () => '',
  };
}

/** Static state + a spy dispatch. */
function renderApp(overrides: Partial<GameState> = {}) {
  const dispatch = vi.fn();
  vi.mocked(usePersistentGame).mockReturnValue(
    persistentGame(deepFreeze({ ...WORLD, gamePhase: 'SPACEPORT_WELCOME', ...overrides }), dispatch)
  );
  render(<App />);
  return dispatch;
}

/** The real reducer behind the hook, so dispatched actions change what the App renders. */
function renderLiveApp(initial: Partial<GameState> = {}) {
  let dispatchRef: (action: GameAction) => void = () => {};
  vi.mocked(usePersistentGame).mockImplementation(() => {
    const [state, dispatch] = useReducer(gameReducer, {
      ...WORLD,
      gamePhase: 'STAR_SYSTEM_HUB',
      ...initial,
    } as GameState);
    dispatchRef = dispatch;
    return persistentGame(state, dispatch);
  });
  render(<App />);
  return (action: GameAction) => act(() => dispatchRef(action));
}

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
});

/** Expand a collapsed probe panel (Probe Bay / Launch Probe) once. */
async function openPanel(panel: HTMLElement) {
  const toggle = within(panel).getByRole('button', { name: /^(Probe Bay|Launch Probe)/ });
  if (toggle.getAttribute('aria-expanded') !== 'true') await userEvent.click(toggle);
}

describe('Spaceport Probe Bay', () => {
  it('buys a probe from the welcome screen', async () => {
    const dispatch = renderApp({ credits: 500 });
    const bay = screen.getByRole('region', { name: 'Probe Bay' });
    await openPanel(bay);
    await userEvent.click(within(bay).getByRole('button', { name: /Buy Recon Probe/ }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'BUY_PROBE', payload: { tierId: 'recon' } });
  });

  it('is also on the market screen and shows owned counts', async () => {
    const dispatch = renderApp({
      gamePhase: 'SPACEPORT_MARKET',
      credits: 500,
      probes: { recon: 0, survey: 4 },
    });
    const bay = screen.getByRole('region', { name: 'Probe Bay' });
    expect(within(bay).getByText('Owned: 4')).toBeInTheDocument();
    await openPanel(bay);
    await userEvent.click(screen.getByRole('button', { name: /Buy Survey Probe/ }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'BUY_PROBE', payload: { tierId: 'survey' } });
  });

  it('disables a probe the player cannot afford', async () => {
    renderApp({ credits: 50 });
    await openPanel(screen.getByRole('region', { name: 'Probe Bay' }));
    expect(screen.getByRole('button', { name: /Buy Survey Probe/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Buy Recon Probe/ })).toBeEnabled();
  });

  it('is not offered away from a Spaceport', () => {
    renderApp({ gamePhase: 'STAR_SYSTEM_HUB' });
    expect(screen.queryByRole('region', { name: 'Probe Bay' })).not.toBeInTheDocument();
  });
});

describe('Launch Probe', () => {
  /** A heading with a real hyperlane out of Sol in the seeded test universe. */
  const HEADING = launchableHeading();

  async function launchFrom(panel: HTMLElement) {
    await openPanel(panel);
    await userEvent.click(within(panel).getByRole('radio', { name: HEADING }));
    await userEvent.click(within(panel).getByRole('button', { name: `Launch ${HEADING}` }));
  }

  it('launches from the system hub', async () => {
    const dispatch = renderApp({ gamePhase: 'STAR_SYSTEM_HUB', probes: { recon: 1, survey: 0 } });
    await launchFrom(screen.getAllByRole('region', { name: 'Launch Probe' })[0]);
    expect(dispatch).toHaveBeenCalledWith({
      type: 'LAUNCH_PROBE',
      payload: { tierId: 'recon', direction: HEADING },
    });
  });

  it('launches from the Spaceport welcome screen', async () => {
    const dispatch = renderApp({ probes: { recon: 0, survey: 1 } });
    const panel = screen.getAllByRole('region', { name: 'Launch Probe' })[0];
    await openPanel(panel);
    await userEvent.click(within(panel).getByRole('radio', { name: 'Survey (1)' }));
    await launchFrom(panel);
    expect(dispatch).toHaveBeenCalledWith({
      type: 'LAUNCH_PROBE',
      payload: { tierId: 'survey', direction: HEADING },
    });
  });

  it('is in the Nav drawer tab too', async () => {
    const dispatch = renderApp({
      gamePhase: 'STAR_SYSTEM_HUB',
      probes: { recon: 1, survey: 0 },
    });
    const drawer = within(screen.getByTestId('bottom-drawer'));
    await userEvent.click(drawer.getByRole('tab', { name: 'Nav' }));
    await launchFrom(drawer.getByRole('region', { name: 'Launch Probe' }));
    expect(dispatch).toHaveBeenCalledWith({
      type: 'LAUNCH_PROBE',
      payload: { tierId: 'recon', direction: HEADING },
    });
  });

  it('shows a Spaceport hint and a disabled Launch when no probe is owned', async () => {
    renderApp({ gamePhase: 'STAR_SYSTEM_HUB', probes: { recon: 0, survey: 0 } });
    const panel = screen.getAllByRole('region', { name: 'Launch Probe' })[0];
    await openPanel(panel);
    expect(within(panel).getByText('None on board. Buy at Spaceport.')).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: /^Launch N/ })).toBeDisabled();
  });

  it('explains a heading with no hyperlane instead of launching', async () => {
    // Sol keeps exactly one lane, so every heading pointing away from it is a dead end.
    const [onlyLane] = WORLD.universeEdges.filter((e) => e.sourceId === 'sol');
    const universeEdges = [
      ...WORLD.universeEdges.filter((e) => e.sourceId !== 'sol' && e.targetId !== 'sol'),
      onlyLane,
    ];
    const target = WORLD.universeNodes[onlyLane.targetId];
    const away = target.x >= 0 ? 'W' : 'E';
    renderApp({ gamePhase: 'STAR_SYSTEM_HUB', probes: { recon: 1, survey: 0 }, universeEdges });
    const panel = screen.getAllByRole('region', { name: 'Launch Probe' })[0];
    await openPanel(panel);
    await userEvent.click(within(panel).getByRole('radio', { name: away }));
    expect(within(panel).getByRole('button', { name: `Launch ${away}` })).toBeDisabled();
    expect(within(panel).getByRole('status')).toHaveTextContent('No hyperlane leaves Sol');
  });
});

describe('probe retirement report in the help slot', () => {
  it('shows the report with a dismiss X and dispatches DISMISS_PROBE_NOTICE', async () => {
    const dispatch = renderApp({
      gamePhase: 'STAR_SYSTEM_HUB',
      latestRetiredProbeNotice: NOTICE,
    });
    const bar = screen.getByTestId('help-bar');
    expect(bar).toHaveTextContent(REPORT);
    expect(bar.nextElementSibling).toBe(screen.getByTestId('screen-action-dock'));
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss probe report' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'DISMISS_PROBE_NOTICE' });
  });

  it('dismissing restores the normal contextual help text', async () => {
    renderLiveApp({ latestRetiredProbeNotice: NOTICE });
    expect(screen.getByTestId('help-bar')).toHaveTextContent(REPORT);
    expect(screen.getByTestId('help-bar')).not.toHaveTextContent('Star system.');
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss probe report' }));
    expect(screen.getByTestId('help-bar')).toHaveTextContent('Star system.');
    expect(screen.queryByRole('button', { name: 'Dismiss probe report' })).not.toBeInTheDocument();
  });

  it('a contract expiry warning outranks the probe report', () => {
    renderApp({
      gamePhase: 'STAR_SYSTEM_HUB',
      latestRetiredProbeNotice: NOTICE,
      recentExpiredContracts: [
        {
          id: 'job-sol-3',
          kind: 'passenger',
          title: 'Amara Okafor',
          originSystemId: 'sol',
          destinationSystemId: 'sol',
          depositCredits: 48,
          bidCredits: 480,
          expiredAtTick: 90,
        },
      ],
    });
    expect(screen.getByRole('button', { name: 'Dismiss contract alert' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Dismiss probe report' })).not.toBeInTheDocument();
  });
});

describe('a probe flying through the live shell', () => {
  it('buy → launch → retire shows the report in the help slot', async () => {
    const send = renderLiveApp({ gamePhase: 'SPACEPORT_WELCOME', credits: 500 });
    send({ type: 'BUY_PROBE', payload: { tierId: 'recon' } });
    expect(screen.getByText('Owned: 1')).toBeInTheDocument();
    send({
      type: 'LAUNCH_PROBE',
      payload: { tierId: 'recon', direction: launchableHeading() },
    });
    expect(screen.getAllByText('In flight: 1').length).toBeGreaterThan(0);
    send({ type: 'TICK', payload: { deltaMs: 1_000_000, deltaSeconds: 1000 } });
    expect(screen.getByTestId('help-bar')).toHaveTextContent(/lost contact at .* after mapping/);
    expect(screen.getAllByText('In flight: 0').length).toBeGreaterThan(0);
  });
});
