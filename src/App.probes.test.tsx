/**
 * Unmanned probes end to end through the App shell (jsdom): buying at a Spaceport,
 * launching from the hub's system sheet and the Spaceport, the retirement report in the help slot (and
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
  tierId: 'recon_mk2',
  direction: 'NE',
  systemsRevealedCount: 3,
  lastSystemId: 'x',
  lastSystemName: 'Kepler',
  reason: 'out_of_range',
};

const DIRECTIONS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

const COMPASS_NAMES: Readonly<Record<(typeof DIRECTIONS)[number], string>> = {
  N: 'North',
  NE: 'Northeast',
  E: 'East',
  SE: 'Southeast',
  S: 'South',
  SW: 'Southwest',
  W: 'West',
  NW: 'Northwest',
};

/** The compass cell for a heading; a dotted cell adds ", lane ahead" to its name. */
const compassCell = (heading: (typeof DIRECTIONS)[number]) =>
  new RegExp(`^${COMPASS_NAMES[heading]}(, lane ahead)?$`);

function isLaunchable(direction: (typeof DIRECTIONS)[number]): boolean {
  const ready: GameState = {
    ...WORLD,
    gamePhase: 'STAR_SYSTEM_HUB',
    probes: { recon_mk1: 1, recon_mk2: 1, recon_mk3: 0 },
  };
  const next = gameReducer(ready, {
    type: 'LAUNCH_PROBE',
    payload: { tierId: 'recon_mk1', direction },
  });
  return next.activeProbes.length === 1;
}

function launchableHeading(): (typeof DIRECTIONS)[number] {
  const heading = DIRECTIONS.find(isLaunchable);
  if (!heading) throw new Error('test setup: no launchable heading from Sol');
  return heading;
}

const REPORT = 'Recon Probe Mk II (NE) lost contact at Kepler after mapping 3 systems.';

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
  it('has no Probe Bay tile and no launch card on the welcome screen', () => {
    renderApp({ credits: 500 });
    expect(screen.queryByRole('button', { name: /Probe Bay/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Launch Probe' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Buy Recon Probe/ })).not.toBeInTheDocument();
  });

  it('sells the probes as market rows and shows how many are held', async () => {
    const dispatch = renderApp({
      gamePhase: 'SPACEPORT_MARKET',
      credits: 500,
      probes: { recon_mk1: 0, recon_mk2: 4, recon_mk3: 0 },
    });
    const mk2 = within(screen.getByTestId('trade-row-MK2'));
    expect(mk2.getByText('Held 4 · probe')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('trade-row-MK2'));
    await userEvent.click(screen.getByRole('button', { name: /^Buy 1 Recon Probe Mk II/ }));
    expect(dispatch).toHaveBeenCalledWith({
      type: 'BUY_PROBE',
      payload: { tierId: 'recon_mk2' },
    });
  });

  it('blocks a probe the player cannot afford and offers one they can', async () => {
    renderApp({ gamePhase: 'SPACEPORT_MARKET', credits: 50 });
    await userEvent.click(screen.getByRole('button', { name: /^Trade Recon Probe Mk II,/ }));
    expect(screen.getByRole('button', { name: 'Buy Recon Probe Mk II' })).toBeDisabled();
    expect(screen.getByText('Not enough credits for one unit.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await userEvent.click(screen.getByRole('button', { name: /^Trade Recon Probe Mk I,/ }));
    expect(screen.getByRole('button', { name: /^Buy 1 Recon Probe Mk I/ })).toBeEnabled();
  }, 15_000);

  it('is not offered away from a Spaceport', () => {
    renderApp({ gamePhase: 'STAR_SYSTEM_HUB' });
    expect(screen.queryByTestId('trade-row-MK1')).not.toBeInTheDocument();
  });
});

describe('HUD probe pills', () => {
  it('shows the Recon Mk I and Mk II Probes owned in the Top HUD', () => {
    renderApp({ probes: { recon_mk1: 3, recon_mk2: 1, recon_mk3: 0 } });
    const hud = within(screen.getByTestId('top-hud-bar'));
    expect(hud.getByLabelText('3 Recon Probe Mk Is owned')).toHaveTextContent('3');
    expect(hud.getByLabelText('1 Recon Probe Mk IIs owned')).toHaveTextContent('1');
  });
});

describe('Launch Probe', () => {
  /** A heading with a real hyperlane out of Sol in the seeded test universe. */
  const HEADING = launchableHeading();

  async function openPanel(panel: HTMLElement) {
    const toggle = within(panel).getByRole('button', { name: /^Launch Probe/ });
    if (toggle.getAttribute('aria-expanded') !== 'true') await userEvent.click(toggle);
  }

  /** Probes launch from Comms ▸ Probes, wherever the ship is. */
  async function probesPanel(): Promise<HTMLElement> {
    const drawer = screen.getByTestId('bottom-drawer');
    await userEvent.click(within(drawer).getByRole('tab', { name: 'Comms' }));
    await userEvent.click(await within(drawer).findByRole('radio', { name: /^Probes/ }));
    return within(drawer).getByRole('region', { name: 'Launch Probe' });
  }

  async function launchFrom(panel: HTMLElement) {
    await openPanel(panel);
    await userEvent.click(within(panel).getByRole('radio', { name: compassCell(HEADING) }));
    await userEvent.click(within(panel).getByRole('button', { name: `Launch ${HEADING}` }));
  }

  it('launches from Comms ▸ Probes at the system hub', async () => {
    const dispatch = renderApp({
      gamePhase: 'STAR_SYSTEM_HUB',
      probes: { recon_mk1: 1, recon_mk2: 0, recon_mk3: 0 },
    });
    await launchFrom(await probesPanel());
    expect(dispatch).toHaveBeenCalledWith({
      type: 'LAUNCH_PROBE',
      payload: { tierId: 'recon_mk1', direction: HEADING },
    });
  });

  it('keeps the hub dock free of any probe control', () => {
    renderApp({
      gamePhase: 'STAR_SYSTEM_HUB',
      probes: { recon_mk1: 1, recon_mk2: 0, recon_mk3: 0 },
    });
    expect(within(screen.getByTestId('map-dock')).queryByText(/Probe/)).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Launch Probe' })).not.toBeInTheDocument();
  });

  it('launches from the Spaceport welcome screen through Comms ▸ Probes', async () => {
    const dispatch = renderApp({ probes: { recon_mk1: 0, recon_mk2: 1, recon_mk3: 0 } });
    const panel = await probesPanel();
    await openPanel(panel);
    await userEvent.click(within(panel).getByRole('radio', { name: 'Recon Mk II (1)' }));
    await launchFrom(panel);
    expect(dispatch).toHaveBeenCalledWith({
      type: 'LAUNCH_PROBE',
      payload: { tierId: 'recon_mk2', direction: HEADING },
    });
  });

  it('shows a Spaceport hint and a disabled Launch when no probe is owned', async () => {
    renderApp({
      gamePhase: 'STAR_SYSTEM_HUB',
      probes: { recon_mk1: 0, recon_mk2: 0, recon_mk3: 0 },
    });
    const panel = await probesPanel();
    await openPanel(panel);
    expect(within(panel).getByText('None on board. Buy at Spaceport.')).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: /^Launch N/ })).toBeDisabled();
  });

  it('explains a system with no outgoing hyperlane instead of launching', async () => {
    const universeEdges = WORLD.universeEdges.filter(
      (e) => e.sourceId !== 'sol' && e.targetId !== 'sol'
    );
    renderApp({
      gamePhase: 'STAR_SYSTEM_HUB',
      probes: { recon_mk1: 1, recon_mk2: 0, recon_mk3: 0 },
      universeEdges,
    });
    const panel = await probesPanel();
    await openPanel(panel);
    await userEvent.click(within(panel).getByRole('radio', { name: compassCell('W') }));
    expect(within(panel).getByRole('button', { name: 'Launch W' })).toBeDisabled();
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

  it('keeps the Next? pill in the HUD while the report is up, and dismissing clears the report', async () => {
    renderLiveApp({ latestRetiredProbeNotice: NOTICE });
    expect(screen.getByTestId('help-bar')).toHaveTextContent(REPORT);
    expect(screen.getByTestId('hud-next-button')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss probe report' }));
    expect(screen.queryByTestId('help-bar')).not.toBeInTheDocument();
    expect(screen.getByTestId('hud-next-button')).toBeInTheDocument();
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
    const send = renderLiveApp({ gamePhase: 'SPACEPORT_MARKET', credits: 500 });
    send({ type: 'BUY_PROBE', payload: { tierId: 'recon_mk1' } });
    expect(
      within(screen.getByTestId('top-hud-bar')).getByLabelText('1 Recon Probe Mk Is owned')
    ).toBeInTheDocument();
    send({ type: 'LEAVE_MARKET' });
    send({
      type: 'LAUNCH_PROBE',
      payload: { tierId: 'recon_mk1', direction: launchableHeading() },
    });
    await userEvent.click(
      within(screen.getByTestId('bottom-drawer')).getByRole('tab', { name: 'Hold' })
    );
    expect(screen.getByTestId('hold-probe-summary')).toHaveTextContent('1 in flight');
    send({ type: 'TICK', payload: { deltaMs: 1_000_000, deltaSeconds: 1000 } });
    expect(screen.getByTestId('help-bar')).toHaveTextContent(/lost contact at .* after mapping/);
    expect(screen.getByTestId('hold-probe-summary')).toHaveTextContent('0 in flight');
  });
});

describe('Comms ▸ Probes list and detail', () => {
  it('opens a launched probe from the list, shows its detail and jumps to it on the map', async () => {
    const send = renderLiveApp({
      gamePhase: 'STAR_SYSTEM_HUB',
      probes: { recon_mk1: 1, recon_mk2: 0, recon_mk3: 0 },
    });
    send({
      type: 'LAUNCH_PROBE',
      payload: { tierId: 'recon_mk1', direction: launchableHeading() },
    });
    const drawer = screen.getByTestId('bottom-drawer');
    await userEvent.click(within(drawer).getByRole('tab', { name: 'Comms' }));
    await userEvent.click(await within(drawer).findByRole('radio', { name: /^Probes \(1\)/ }));
    const flying = within(drawer).getByRole('list', { name: 'Probes in flight' });
    await userEvent.click(within(flying).getByRole('button', { name: /^Aldrin-1/ }));
    expect(within(drawer).getByRole('heading', { name: 'Aldrin-1' })).toBeInTheDocument();
    await userEvent.click(within(drawer).getByRole('button', { name: 'Show on star map' }));
    expect(within(drawer).queryByRole('heading', { name: 'Aldrin-1' })).not.toBeInTheDocument();
    expect(within(drawer).getByRole('tab', { name: 'Comms' })).toBeInTheDocument();
  });
});
