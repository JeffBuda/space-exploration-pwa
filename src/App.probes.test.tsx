/**
 * Unmanned probes end to end through the App shell (jsdom): buying at a Spaceport,
 * launching from the hub and the Nav tab, the retirement report in the help slot (and
 * its dismissal restoring the normal help text), and probes flying on live ticks.
 */
import { useReducer } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createInitialGameState, type GameAction, type GameState } from '@/engine/gameStateMachine';
import type { RetiredProbeNotice } from '@/engine/probe.types';
import { deepFreeze } from '@/test/deepFreeze';
import { withTutorialOff } from '@/test/tutorialFixtures';

vi.mock('@/hooks/usePersistentGame', () => ({ usePersistentGame: vi.fn() }));

import { usePersistentGame } from '@/hooks/usePersistentGame';
import { App } from '@/App';
import { gameReducer } from '@/game/gameReducer';

// These suites render the whole App and click through it; a full parallel run is slower than the default 5 s.
vi.setConfig({ testTimeout: 15_000 });

const WORLD = withTutorialOff(createInitialGameState('test-seed'));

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
    });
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

describe('Spaceport Market probe rows', () => {
  it('keeps the Probe Bay collapsed on the welcome screen', () => {
    renderApp({ credits: 500 });
    expect(screen.queryByRole('region', { name: 'Launch Probe' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Buy Recon Probe/ })).not.toBeInTheDocument();
  });

  it('sells the probes as market rows and shows how many are held', async () => {
    const dispatch = renderApp({
      gamePhase: 'SPACEPORT_MARKET',
      credits: 500,
      probes: { recon: 0, survey: 4 },
    });
    const survey = within(screen.getByTestId('trade-row-SVY'));
    expect(survey.getByText('Held 4 · probe')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('trade-row-SVY'));
    await userEvent.click(screen.getByRole('button', { name: /^Buy 1 Survey Probe/ }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'BUY_PROBE', payload: { tierId: 'survey' } });
  });

  it('blocks a probe the player cannot afford and offers one they can', async () => {
    renderApp({ gamePhase: 'SPACEPORT_MARKET', credits: 50 });
    await userEvent.click(screen.getByRole('button', { name: /^Trade Survey Probe/ }));
    expect(screen.getByRole('button', { name: 'Buy Survey Probe' })).toBeDisabled();
    expect(screen.getByText('Not enough credits for one unit.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await userEvent.click(screen.getByRole('button', { name: /^Trade Recon Probe/ }));
    expect(screen.getByRole('button', { name: /^Buy 1 Recon Probe/ })).toBeEnabled();
  }, 15_000);

  it('is not offered away from a Spaceport', () => {
    renderApp({ gamePhase: 'STAR_SYSTEM_HUB' });
    expect(screen.queryByTestId('trade-row-RCN')).not.toBeInTheDocument();
  });
});

describe('HUD probe pills', () => {
  it('shows the Recon and Survey Probes owned in the Top HUD', () => {
    renderApp({ probes: { recon: 3, survey: 1 } });
    const hud = within(screen.getByTestId('top-hud-bar'));
    expect(hud.getByLabelText('3 Recon Probes owned')).toHaveTextContent('3');
    expect(hud.getByLabelText('1 Survey Probes owned')).toHaveTextContent('1');
  });
});

describe('Launch Probe', () => {
  /** A heading with a real hyperlane out of Sol in the seeded test universe. */
  const HEADING = launchableHeading();

  async function openPanel(panel: HTMLElement) {
    const toggle = within(panel).getByRole('button', { name: /^Launch Probe/ });
    if (toggle.getAttribute('aria-expanded') !== 'true') await userEvent.click(toggle);
  }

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
    await userEvent.click(screen.getByRole('button', { name: /Probe Bay/ }));
    const panel = screen.getByRole('region', { name: 'Launch Probe' });
    await openPanel(panel);
    await userEvent.click(within(panel).getByRole('radio', { name: 'Survey (1)' }));
    await launchFrom(panel);
    expect(dispatch).toHaveBeenCalledWith({
      type: 'LAUNCH_PROBE',
      payload: { tierId: 'survey', direction: HEADING },
    });
  });

  it('is in the Nav tab too', async () => {
    const dispatch = renderApp({
      gamePhase: 'STAR_SYSTEM_HUB',
      probes: { recon: 1, survey: 0 },
    });
    const drawer = within(screen.getByTestId('bottom-drawer'));
    await userEvent.click(drawer.getByRole('tab', { name: 'Nav' }));
    await userEvent.click(drawer.getByRole('radio', { name: 'Probe' }));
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

  it('dismissing restores the Next strip', async () => {
    renderLiveApp({ latestRetiredProbeNotice: NOTICE });
    expect(screen.getByTestId('help-bar')).toHaveTextContent(REPORT);
    expect(screen.queryByTestId('objective-strip')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss probe report' }));
    expect(screen.getByTestId('objective-strip')).toHaveTextContent('NEXT');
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
  it('buy → launch → retire shows the report in the help slot', () => {
    const send = renderLiveApp({ gamePhase: 'SPACEPORT_MARKET', credits: 500 });
    send({ type: 'BUY_PROBE', payload: { tierId: 'recon' } });
    expect(
      within(screen.getByTestId('top-hud-bar')).getByLabelText('1 Recon Probes owned')
    ).toBeInTheDocument();
    send({ type: 'LEAVE_MARKET' });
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
