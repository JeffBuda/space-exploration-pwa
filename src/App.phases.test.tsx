/**
 * Fast component-level replacement for the per-phase checks that used to live
 * in tests/e2e/verified-controls.spec.ts: for every verified GamePhase, the
 * App shell renders the right HUD title, screen copy and action-dock CTAs, the
 * CTAs dispatch the right reducer action, and no WIP control leaks by default.
 *
 * `usePersistentGame` is mocked, so there is no IndexedDB, browser or server.
 * State inputs are deep-frozen: any mutation by the UI throws.
 */
import { jammerConfigFor } from '@/minigames/signal-jammer/config';
import { MINIGAME_DEFS } from '@/minigames';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
  CelestialBody,
  GameAction,
  GamePhase,
  GameState,
} from '@/engine/gameStateMachine.types';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { marketAt } from '@/engine/portMarkets';
import { preloadMinigameUis } from '@/minigames/ui.index';
import { deepFreeze } from '@/test/deepFreeze';
import { stubCanvasContext } from '@/test/fakeCanvas';
import { withTutorialOff } from '@/test/tutorialFixtures';

vi.mock('@/hooks/usePersistentGame', () => ({ usePersistentGame: vi.fn() }));

import { usePersistentGame } from '@/hooks/usePersistentGame';
import { App } from '@/App';
import { gameReducer } from '@/game/gameReducer';

const mockUsePersistentGame = vi.mocked(usePersistentGame);
const dispatch = vi.fn<(action: GameAction) => void>();

const BASE = withTutorialOff(createInitialGameState('test-seed'));
const SOL_BODIES = BASE.universeBodies.sol ?? [];
const SAFE_BODY = SOL_BODIES.find((b) => b.safety === 'Safe' && b.minableElements.length > 0);

function need<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`fixture missing: ${what}`);
  return value;
}

const safeBody: CelestialBody = need(SAFE_BODY, 'safe Sol body');

/** Game chunks load on first use; loading them up front keeps the first cold Suspense retry out of the specs. */
beforeAll(async () => {
  await preloadMinigameUis();
});

/** Upper bound for a game's first render; warm renders settle in well under 100 ms. */
const COLD_MINIGAME_MS = 15_000;

/**
 * A game's code loads on first use, so wait until the stage shell has settled before asserting.
 * The render must be awaited inside `act`: a sync render that suspends on the chunk never resumes.
 */
async function renderMinigame(overrides: Partial<GameState> = {}): Promise<GameState> {
  const state = await act(() => Promise.resolve(renderPhase('MINIGAME', overrides)));
  await waitFor(
    () => {
      expect(screen.queryByText('Loading game')).not.toBeInTheDocument();
      expect(screen.getByTestId('app-shell')).toBeInTheDocument();
    },
    { timeout: COLD_MINIGAME_MS }
  );
  return state;
}

function renderPhase(phase: GamePhase, overrides: Partial<GameState> = {}): GameState {
  const state = deepFreeze({
    ...BASE,
    gamePhase: phase,
    credits: 100,
    currentEnergy: 100,
    ...overrides,
  });
  mockUsePersistentGame.mockReturnValue({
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
  });
  render(<App />);
  return state;
}

const hud = () => screen.getByTestId('top-hud-bar');
const dock = () => screen.getByTestId('screen-action-dock');
const dockButton = (name: string | RegExp) => within(dock()).getByRole('button', { name });
/** A minigame stage is chromeless: its CTA stack is the stage's own dock, not the shell's. */
const stageDock = () => screen.getByTestId('fullscreen-stage-dock');
const stageButton = (name: string | RegExp) => within(stageDock()).getByRole('button', { name });
/** The first tap of a combo is tier 0: the payload carries the TIER, never the skip. */
const expectTimeSkipDispatched = (comboTier = 0, extraPayload: Record<string, unknown> = {}) =>
  expect(dispatch).toHaveBeenCalledWith({
    type: 'TIME_SKIP_CLICK',
    payload: { comboTier, ...extraPayload },
  });
const expectNoWip = () => expect(screen.queryByText('WIP')).not.toBeInTheDocument();

beforeEach(() => {
  dispatch.mockReset();
});

describe('INSTALL_GATE', () => {
  it('shows the mission brief and starts the run from Begin mission', async () => {
    renderPhase('INSTALL_GATE');
    expect(screen.getByText('Fill the periodic table.')).toBeInTheDocument();
    expect(screen.queryByTestId('top-hud-bar')).not.toBeInTheDocument();
    expectNoWip();
    await userEvent.click(dockButton('Begin mission'));
    expect(dispatch).toHaveBeenCalledWith({
      type: 'COMPLETE_INSTALL',
      payload: { isStandalone: true, existingRun: false },
    });
  });
});

describe('STAR_SYSTEM_HUB', () => {
  it('titles the HUD, lists bodies and docks the Spaceport CTA', async () => {
    renderPhase('STAR_SYSTEM_HUB');
    expect(hud()).toHaveTextContent('Star System Hub');
    expect(hud()).toHaveTextContent('100');
    expect(screen.getByRole('heading', { name: 'Sol' })).toBeInTheDocument();
    expectNoWip();
    await userEvent.click(dockButton(/Spaceport/));
    expect(dispatch).toHaveBeenCalledWith({
      type: 'ENTER_SPACEPORT',
      payload: { hasSpaceport: true },
    });
  });

  it('with no route, Open Star Chart is the primary CTA and slides the Nav tab open over the screen', async () => {
    renderPhase('STAR_SYSTEM_HUB');
    const chart = dockButton('Open Star Chart');
    expect(chart.className).toContain('bg-primary');
    expect(screen.getByTestId('screen-main')).not.toHaveAttribute('inert');
    await userEvent.click(chart);
    // The drawer overlays the screen (content stays mounted, inert) on the Nav tab.
    expect(screen.getByTestId('screen-main')).toHaveAttribute('inert');
    const drawer = screen.getByTestId('bottom-drawer');
    expect(within(drawer).getByRole('tab', { name: 'Nav', selected: true })).toBeInTheDocument();
    expect(within(drawer).getByTestId('star-map-canvas')).toBeInTheDocument();
    expect(dispatch).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'ENGAGE_WARP' }));
  });

  it('at an unscanned system the hub dock offers Scan System as primary and dispatches the scan', async () => {
    const neighbor = need(
      BASE.universeEdges.find((e) => e.sourceId === 'sol' && e.targetId !== 'sol'),
      'lane out of Sol'
    );
    renderPhase('STAR_SYSTEM_HUB', {
      currentLocationId: neighbor.targetId,
      scannedSystemIds: ['sol'],
      revealedNodeIds: ['sol', neighbor.targetId],
    });
    const scan = dockButton('Scan System (5 EN)');
    expect(scan.className).toContain('bg-primary');
    await userEvent.click(scan);
    expect(dispatch).toHaveBeenCalledWith({ type: 'SCAN_CURRENT_SYSTEM' });
  });

  it('at an unscanned system the Nav tab in the bottom drawer offers Scan System and dispatches the scan', async () => {
    const neighbor = need(
      BASE.universeEdges.find((e) => e.sourceId === 'sol' && e.targetId !== 'sol'),
      'lane out of Sol'
    );
    renderPhase('STAR_SYSTEM_HUB', {
      currentLocationId: neighbor.targetId,
      scannedSystemIds: ['sol'],
      revealedNodeIds: ['sol', neighbor.targetId],
    });
    await userEvent.click(screen.getByRole('tab', { name: 'Nav' }));
    const drawer = within(screen.getByTestId('bottom-drawer'));
    await userEvent.click(drawer.getByRole('button', { name: 'Scan System (5 EN)' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'SCAN_CURRENT_SYSTEM' });
  });

  it('Back to Spaceport is the secondary CTA to the left of the primary Open Star Chart', () => {
    renderPhase('STAR_SYSTEM_HUB');
    const labels = within(dock())
      .getAllByRole('button')
      .map((b) => b.textContent?.trim())
      .filter((label) => !label?.startsWith('Launch Probe'));
    expect(labels).toEqual(['Back to Spaceport', 'Open Star Chart']);
    expect(dockButton('Back to Spaceport').className).toContain('bg-secondary');
  });

  it('with a route, Continue Route is primary and Open Star Chart drops to secondary', () => {
    const neighbor = need(
      Object.values(BASE.universeNodes).find((n) => n.id !== 'sol'),
      'neighbor'
    );
    renderPhase('STAR_SYSTEM_HUB', { activeRoute: [neighbor.id] });
    const [first, , last] = within(dock())
      .getAllByRole('button')
      .filter((b) => !b.textContent?.includes('Launch Probe'));
    expect(last.textContent).toMatch(/Continue Route|Insufficient Energy/);
    expect(last.className).toContain('bg-primary');
    expect(first).toHaveTextContent('Open Star Chart');
    expect(first.className).toContain('bg-secondary');
  });

  it('tapping a body in the Orbit View only selects it; Scan <body> then starts the scan run', async () => {
    renderPhase('STAR_SYSTEM_HUB');
    await userEvent.click(await screen.findByTestId(`orbit-body-${safeBody.id}`));
    expect(dispatch).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'SELECT_BODY' }));
    const card = within(dock()).getByTestId('body-info-card');
    expect(card).toHaveTextContent(safeBody.name);
    const go = dockButton(`Scan ${safeBody.name}`);
    expect(go.className).toContain('bg-primary');
    expect(dockButton('Open Star Chart').className).toContain('bg-secondary');
    await userEvent.click(go);
    expect(dispatch).toHaveBeenCalledWith({
      type: 'START_OR_ADVANCE_SCAN',
      payload: { bodyId: safeBody.id },
    });
    expect(within(dock()).queryByTestId('body-info-card')).not.toBeInTheDocument();
  });

  it('selecting a body card in List View selects it (no travel until Scan)', async () => {
    renderPhase('STAR_SYSTEM_HUB');
    await userEvent.click(screen.getByRole('radio', { name: 'List' }));
    const card = screen.getByText(safeBody.name, { exact: true }).closest('button') as HTMLElement;
    await userEvent.click(card);
    expect(dispatch).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'SELECT_BODY' }));
    expect(card).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(dockButton(`Scan ${safeBody.name}`));
    expect(dispatch).toHaveBeenCalledWith({
      type: 'START_OR_ADVANCE_SCAN',
      payload: { bodyId: safeBody.id },
    });
  });

  it('hides Safe/Unsafe tags until scanned, then reveals them and the minable resources', async () => {
    const unscanned = renderPhase('STAR_SYSTEM_HUB', { scannedBodyIds: [], scannedSystemIds: [] });
    expect(unscanned.scannedBodyIds).toEqual([]);
    expect(screen.queryByText('Safe')).not.toBeInTheDocument();
    expect(screen.queryByText('Unsafe')).not.toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Unsafe' })).not.toBeInTheDocument();
    await userEvent.click(await screen.findByTestId(`orbit-body-${safeBody.id}`));
    const card = within(dock()).getByTestId('body-info-card');
    expect(card).toHaveTextContent('Unscanned');
    expect(card).toHaveTextContent('Spectral hints');
  });

  it('shows the safety tag and full resource list for a scanned body', async () => {
    renderPhase('STAR_SYSTEM_HUB', { scannedBodyIds: [safeBody.id] });
    await userEvent.click(await screen.findByTestId(`orbit-body-${safeBody.id}`));
    const card = within(dock()).getByTestId('body-info-card');
    expect(card).toHaveTextContent('Safe');
    expect(card).toHaveTextContent('Resources');
    for (const symbol of safeBody.minableElements) expect(card).toHaveTextContent(symbol);
  });
});

describe('Nav tab course controls', () => {
  const laneOut = need(
    BASE.universeEdges.find((e) => e.sourceId === 'sol' || e.targetId === 'sol'),
    'a lane out of Sol'
  );
  const nextSystem = laneOut.sourceId === 'sol' ? laneOut.targetId : laneOut.sourceId;
  const scannedSol = { scannedSystemIds: [...BASE.scannedSystemIds, 'sol'] };
  const plottedCourse = {
    ...scannedSol,
    activeRoute: [nextSystem],
    revealedNodeIds: [...BASE.revealedNodeIds, nextSystem],
  };
  const beyondEdge = need(
    BASE.universeEdges.find(
      (e) =>
        (e.sourceId === nextSystem && e.targetId !== 'sol') ||
        (e.targetId === nextSystem && e.sourceId !== 'sol')
    ),
    'a lane beyond the first system'
  );
  const onward = beyondEdge.sourceId === nextSystem ? beyondEdge.targetId : beyondEdge.sourceId;
  const destinationName = need(BASE.universeNodes[nextSystem], 'the first system').name;
  const underway = {
    ...scannedSol,
    activeHop: {
      fromNodeId: 'sol',
      toNodeId: nextSystem,
      remainingSeconds: 60,
      totalSeconds: 60,
      energyCost: 4,
    },
    activeRoute: [onward],
    revealedNodeIds: [...BASE.revealedNodeIds, nextSystem, onward],
  };

  async function openMapTab() {
    await userEvent.click(dockButton('Open Star Chart'));
    return within(screen.getByTestId('bottom-drawer'));
  }

  it('with no course, Set course and Clear are disabled', async () => {
    renderPhase('STAR_SYSTEM_HUB', scannedSol);
    const drawer = await openMapTab();
    expect(drawer.getByRole('button', { name: 'Set course' })).toBeDisabled();
    expect(drawer.getByRole('button', { name: 'Clear' })).toBeDisabled();
  });

  it('Set course dispatches SAVE_ROUTE_SLOT for the plotted course', async () => {
    renderPhase('STAR_SYSTEM_HUB', plottedCourse);
    const drawer = await openMapTab();
    await userEvent.click(drawer.getByRole('button', { name: 'Set course' }));
    expect(dispatch).toHaveBeenCalledWith({
      type: 'SAVE_ROUTE_SLOT',
    });
  });

  it('Clear dispatches CLEAR_ROUTE for the plotted course', async () => {
    renderPhase('STAR_SYSTEM_HUB', plottedCourse);
    const drawer = await openMapTab();
    await userEvent.click(drawer.getByRole('button', { name: 'Clear' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'CLEAR_ROUTE' });
  });

  it('Begin Transit opens the confirmation, which then dispatches ENGAGE_WARP', async () => {
    renderPhase('STAR_SYSTEM_HUB', plottedCourse);
    const drawer = await openMapTab();
    const underway = drawer.getByRole('button', { name: 'Begin Transit' });
    expect(underway).toBeEnabled();
    await userEvent.click(underway);
    expect(dispatch).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'ENGAGE_WARP' }));
    await userEvent.click(screen.getByRole('button', { name: 'Begin Transit' }));
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'ENGAGE_WARP' }));
  });

  it('Aborting the transit confirmation dispatches no ENGAGE_WARP', async () => {
    renderPhase('STAR_SYSTEM_HUB', plottedCourse);
    const drawer = await openMapTab();
    await userEvent.click(drawer.getByRole('button', { name: 'Begin Transit' }));
    await userEvent.click(screen.getByRole('button', { name: 'Abort' }));
    expect(dispatch).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'ENGAGE_WARP' }));
  });

  it('in orbit, Set course and Clear are offered but Begin Transit is not', async () => {
    renderPhase('ORBITING_BODY', plottedCourse);
    await userEvent.click(screen.getByRole('tab', { name: 'Nav' }));
    const drawer = within(screen.getByTestId('bottom-drawer'));
    expect(drawer.getByRole('button', { name: 'Set course' })).toBeEnabled();
    expect(drawer.getByRole('button', { name: 'Clear' })).toBeEnabled();
    expect(drawer.queryByRole('button', { name: 'Begin Transit' })).not.toBeInTheDocument();
  });

  it('underway, Set course and Clear plan onward stops from the destination and Begin Transit is absent', async () => {
    renderPhase('IN_TRANSIT', underway);
    await userEvent.click(screen.getByRole('tab', { name: 'Nav' }));
    const drawer = within(screen.getByTestId('bottom-drawer'));
    expect(drawer.getByRole('button', { name: 'Set course' })).toBeEnabled();
    expect(drawer.getByRole('button', { name: 'Clear' })).toBeEnabled();
    expect(drawer.queryByRole('button', { name: 'Begin Transit' })).not.toBeInTheDocument();
    await userEvent.click(drawer.getByRole('button', { name: 'Set course' }));
    expect(dispatch).toHaveBeenCalledWith({
      type: 'SAVE_ROUTE_SLOT',
    });
  });

  it('underway, tapping the destination of the leg in flight explains the lock and dispatches nothing', async () => {
    renderPhase('IN_TRANSIT', underway);
    await userEvent.click(screen.getByRole('tab', { name: 'Nav' }));
    const drawer = within(screen.getByTestId('bottom-drawer'));
    await userEvent.click(
      drawer.getByRole('button', { name: `${destinationName} (Destination, locked)` })
    );
    expect(dispatch).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'TAP_ROUTE_NODE' }));
    expect(drawer.getByText(/stays locked until you arrive/)).toBeInTheDocument();
  });
});

describe('SPACEPORT screens', () => {
  it('SPACEPORT_WELCOME titles the HUD and wires Enter Market / Undock', async () => {
    renderPhase('SPACEPORT_WELCOME');
    expect(hud()).toHaveTextContent('In Spaceport Sol');
    expectNoWip();
    await userEvent.click(screen.getByRole('button', { name: /Enter Spaceport Market/ }));
    await userEvent.click(screen.getByRole('button', { name: /Undock to System Orbit/ }));
    await userEvent.click(screen.getByRole('button', { name: /Job Board/ }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'ENTER_MARKET' });
    expect(dispatch).toHaveBeenCalledWith({ type: 'UNDOCK_TO_ORBIT' });
    expect(dispatch).toHaveBeenCalledWith({ type: 'ENTER_JOB_BOARD' });
  });

  it('SPACEPORT_WELCOME puts the hub tiles in the content and Undock in the action dock', () => {
    renderPhase('SPACEPORT_WELCOME');
    const enter = screen.getByRole('button', { name: /Enter Spaceport Market/ });
    expect(screen.getByTestId('screen-main')).toContainElement(enter);
    expect(screen.getByTestId('screen-action-dock')).not.toContainElement(enter);
    expect(screen.getByTestId('screen-action-dock')).toContainElement(
      screen.getByRole('button', { name: /Undock to System Orbit/ })
    );
    expect(screen.queryByText(/Port Secure/)).not.toBeInTheDocument();
  });

  it('SPACEPORT_MARKET shows bid/ask and Back to Spaceport dispatches LEAVE_MARKET', async () => {
    renderPhase('SPACEPORT_MARKET');
    expect(hud()).toHaveTextContent('In Spaceport Sol');
    expect(screen.getAllByText(/^Bid \d+ CR$/)).toHaveLength(
      Object.keys(marketAt(BASE.portMarkets, 'sol').prices).length
    );
    expectNoWip();
    await userEvent.click(screen.getByRole('button', { name: 'Back to Spaceport' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'LEAVE_MARKET' });
  });
});

describe('IN_TRANSIT', () => {
  const PORT_NODE = need(
    Object.values(BASE.universeNodes).find((n) => n.id !== 'sol' && n.hasSpaceport),
    'non-Sol spaceport node'
  );
  const NO_PORT_NODE = need(
    Object.values(BASE.universeNodes).find((n) => n.id !== 'sol' && !n.hasSpaceport),
    'non-Sol node without a spaceport'
  );
  const hopTo = (toNodeId: string) => ({
    fromNodeId: 'sol',
    toNodeId,
    remainingSeconds: 300,
    energyCost: 42,
  });

  it('shows warp progress and wires Tap to go faster', async () => {
    renderPhase('IN_TRANSIT', { activeHop: hopTo(NO_PORT_NODE.id) });
    expect(hud()).toHaveTextContent(/^Traveling .+ → .+/);
    expect(screen.getByRole('progressbar', { name: 'Warp progress' })).toBeInTheDocument();
    expect(screen.getByText(/^Arrives in /)).toBeInTheDocument();
    expectNoWip();
    await userEvent.click(dockButton(/Tap to go faster/));
    await userEvent.click(dockButton(/Tap to go faster/));
    expectTimeSkipDispatched(0, { destinationHasSpaceport: false });
    expectTimeSkipDispatched(1, { destinationHasSpaceport: false });
  });

  it('time-skip toward a spaceport system passes destinationHasSpaceport: true', async () => {
    renderPhase('IN_TRANSIT', { activeHop: hopTo(PORT_NODE.id) });
    await userEvent.click(dockButton(/Tap to go faster/));
    expectTimeSkipDispatched(0, { destinationHasSpaceport: true });
  });

  it('the dispatched time-skip completes the hop at a spaceport via the real reducer', async () => {
    const state = renderPhase('IN_TRANSIT', {
      activeHop: { ...hopTo(PORT_NODE.id), remainingSeconds: 1 },
      activeRoute: [PORT_NODE.id],
    });
    await userEvent.click(dockButton(/Tap to go faster/));
    // The App's rAF tick loop may dispatch a TICK before the tap on a slow machine
    // (e.g. under coverage instrumentation), so select the time-skip explicitly.
    const action = need(
      dispatch.mock.calls.map(([a]) => a).find((a) => a.type === 'TIME_SKIP_CLICK'),
      'dispatched TIME_SKIP_CLICK'
    );
    const next = gameReducer(state, action);
    expect(next.gamePhase).toBe('SPACEPORT_WELCOME');
    expect(next.currentLocationId).toBe(PORT_NODE.id);
    expect(next.lastSpaceportSystemId).toBe(PORT_NODE.id);
    expect(next.activeHop).toBeNull();
  });

  it('time-skip toward an unknown node falls back to destinationHasSpaceport: false', async () => {
    renderPhase('IN_TRANSIT', { activeHop: hopTo('no-such-node') });
    await userEvent.click(dockButton(/Tap to go faster/));
    expectTimeSkipDispatched(0, { destinationHasSpaceport: false });
  });
});

describe('Top HUD stats', () => {
  it('shows the route leg while in transit', () => {
    const [first, second] = Object.values(BASE.universeNodes).filter((n) => n.id !== 'sol');
    renderPhase('IN_TRANSIT', {
      activeHop: { fromNodeId: 'sol', toNodeId: first.id, remainingSeconds: 30, energyCost: 4 },
      activeRoute: [second.id],
    });
    expect(within(hud()).getByLabelText('Route leg 1 of 2')).toHaveTextContent('Leg 1/2');
  });

  it('counts held contracts', () => {
    renderPhase('STAR_SYSTEM_HUB', {
      cargo: { Fe: 12, H: 3 },
      activeContracts: [
        {
          id: 'job-sol-1',
          kind: 'passenger',
          distanceTier: 'local',
          deadlineBucket: 'session',
          passengerName: 'Test Rider',
          originSystemId: 'sol',
          destinationSystemId: 'kepler',
          hopCount: 1,
          timeLimitSeconds: 100,
          bidCredits: 200,
          depositCredits: 20,
          acceptedAtElapsedSeconds: 0,
          remainingSeconds: 90,
        },
      ],
    });
    expect(within(hud()).getByLabelText('1 active contracts')).toBeInTheDocument();
    expect(within(hud()).queryByLabelText(/Route leg/)).not.toBeInTheDocument();
  });

  it('names the system and the body while orbiting it', () => {
    renderPhase('ORBITING_BODY', { selectedBodyId: safeBody.id });
    expect(hud()).toHaveTextContent(`Sol › ${safeBody.name}`);
  });
});

describe('ORBITING_BODY', () => {
  const orbit = { selectedBodyId: safeBody.id };

  it('unscanned: offers Scan <body>, hides Land, Back to System dispatches', async () => {
    renderPhase('ORBITING_BODY', orbit);
    expect(hud()).toHaveTextContent(`Orbiting ${safeBody.name}`);
    expect(screen.getByRole('heading', { name: safeBody.name })).toBeInTheDocument();
    expect(screen.queryByText('Safe')).not.toBeInTheDocument();
    expect(within(dock()).queryByRole('button', { name: 'Land' })).not.toBeInTheDocument();
    await userEvent.click(dockButton(new RegExp(`Scan ${safeBody.name}`)));
    expect(dispatch).toHaveBeenCalledWith({
      type: 'START_OR_ADVANCE_SCAN',
      payload: { bodyId: safeBody.id },
    });
    await userEvent.click(dockButton(/Back to System/));
    expect(dispatch).toHaveBeenCalledWith({ type: 'BACK_TO_SYSTEM' });
  });

  it('scanned: reveals minable elements and Land, with no Safe badge', async () => {
    renderPhase('ORBITING_BODY', {
      ...orbit,
      scannedBodyIds: [safeBody.id],
    });
    expect(screen.queryByText('Safe')).not.toBeInTheDocument();
    expect(
      within(dock()).queryByRole('button', { name: new RegExp(`Scan ${safeBody.name}`) })
    ).not.toBeInTheDocument();
    await userEvent.click(dockButton('Land'));
    expect(dispatch).toHaveBeenCalledWith({ type: 'APPROACH_LANDING' });
  });
});

describe('landing entry', () => {
  it('has no descent screen: Land starts the lander run straight away', async () => {
    renderPhase('ORBITING_BODY', {
      selectedBodyId: safeBody.id,
      scannedBodyIds: [safeBody.id],
    });
    expectNoWip();
    expect(screen.queryByText(/Time to landing/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Accelerate Descent/ })).not.toBeInTheDocument();
    await userEvent.click(dockButton('Land'));
    expect(dispatch).toHaveBeenCalledWith({ type: 'APPROACH_LANDING' });
  });
});

describe('MINING_PROBE_LANDER', () => {
  const landing = (safety: 'Safe' | 'Unsafe') => {
    const [systemId, bodies] = need(
      Object.entries(BASE.universeBodies).find(([, list]) => list.some((b) => b.safety === safety)),
      `${safety} body`
    );
    const body = need(
      bodies.find((b) => b.safety === safety),
      `${safety} body`
    );
    return {
      currentLocationId: systemId,
      selectedBodyId: body.id,
      scannedBodyIds: [body.id],
      minigames: {
        attempts: {},
        lastAssist: null,
        active: { kind: 'MINING_PROBE_LANDER' as const, key: 'phases::lander::1', attempt: 1 },
      },
    };
  };
  const playerActions = () => dispatch.mock.calls.map(([a]) => a).filter((a) => a.type !== 'TICK');
  const restoreCanvas = stubCanvasContext();
  afterAll(restoreCanvas);

  it(
    'opens chromeless on Instructions with Start Landing + Flip a Quark, then plays with no dock',
    async () => {
      await renderMinigame(landing('Safe'));
      expect(screen.getByTestId('app-shell')).toHaveAttribute('data-screen-chrome', 'none');
      expect(screen.queryByTestId('top-hud-bar')).not.toBeInTheDocument();
      expect(screen.queryByTestId('bottom-drawer')).not.toBeInTheDocument();
      expect(screen.getByTestId('minigame-instructions')).toBeInTheDocument();
      expect(stageButton('Start Landing')).toBeInTheDocument();
      expect(screen.queryByTestId('lander-telemetry')).not.toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expectNoWip();
      expect(within(stageDock()).getAllByRole('button')).toHaveLength(2);
      await userEvent.click(stageButton('Start Landing'));
      expect(screen.getByTestId('app-shell')).toHaveAttribute('data-screen-chrome', 'none');
      expect(await screen.findByTestId('lander-telemetry')).toBeInTheDocument();
      expect(screen.queryByTestId('fullscreen-stage-dock')).not.toBeInTheDocument();
      expect(screen.queryByText(/d100 Roll:/)).not.toBeInTheDocument();
    },
    COLD_MINIGAME_MS
  );

  it('badges an Unsafe body once playing', async () => {
    await renderMinigame(landing('Unsafe'));
    await userEvent.click(stageButton('Start Landing'));
    expect(await screen.findByText('Unsafe')).toBeInTheDocument();
  });

  it('Start Landing enables the thrusters and dispatches nothing', async () => {
    await renderMinigame(landing('Safe'));
    expect(screen.queryByRole('button', { name: /Main thrust thruster/ })).not.toBeInTheDocument();
    await userEvent.click(stageButton('Start Landing'));
    expect(screen.getByRole('button', { name: /Main thrust thruster/ })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Start Landing' })).not.toBeInTheDocument();
    expect(playerActions()).toEqual([]);
  });

  it('Flip a Quark on Instructions dispatches MINIGAME_ASSIST; no abort is offered', async () => {
    await renderMinigame(landing('Safe'));
    expect(screen.queryByRole('button', { name: 'Abort Landing' })).not.toBeInTheDocument();
    await userEvent.click(stageButton(/Flip a Quark/));
    expect(playerActions()).toEqual([{ type: 'MINIGAME_ASSIST' }]);
  });
});

describe('LANDED_MINING', () => {
  it('lists minable elements, selecting dispatches SELECT_MINING_ELEMENT, Take Off dispatches TAKE_OFF', async () => {
    renderPhase('LANDED_MINING', {
      selectedBodyId: safeBody.id,
      scannedBodyIds: [safeBody.id],
      miningElement: null,
    });
    expect(hud()).toHaveTextContent(`Mining on ${safeBody.name}`);
    expect(hud()).toHaveTextContent('100/100');
    expect(screen.getByText('Element to Mine')).toBeInTheDocument();
    expectNoWip();
    const symbol = need(safeBody.minableElements[0], 'minable element');
    const list = screen.getByText('Element to Mine').parentElement as HTMLElement;
    await userEvent.click(within(list).getAllByRole('button')[0]);
    expect(dispatch).toHaveBeenCalledWith({
      type: 'SELECT_MINING_ELEMENT',
      payload: { elementSymbol: symbol },
    });
    await userEvent.click(dockButton('Take Off / Leave Surface'));
    expect(dispatch).toHaveBeenCalledWith({ type: 'TAKE_OFF' });
  });
});

describe('LANDED_MINING dock', () => {
  const landedOverrides = { selectedBodyId: safeBody.id, scannedBodyIds: [safeBody.id] };

  it('Tap to accelerate is the live primary CTA; Take Off is the secondary Back button to its left', async () => {
    const symbol = need(safeBody.minableElements[0], 'minable element');
    renderPhase('LANDED_MINING', { ...landedOverrides, miningElement: symbol });
    const [second, first] = within(dock()).getAllByRole('button');
    expect(first).toHaveTextContent('Tap to accelerate');
    expect(first).toBeEnabled();
    expect(first.className).toContain('bg-primary');
    expect(second).toHaveTextContent('Take Off / Leave Surface');
    expect(second.className).toContain('bg-secondary');
    await userEvent.click(first);
    expectTimeSkipDispatched();
  });

  it('Tap to accelerate stays disabled only while no element is being extracted', () => {
    renderPhase('LANDED_MINING', { ...landedOverrides, miningElement: null });
    expect(dockButton(/Tap to accelerate/)).toBeDisabled();
  });
});

describe('MINIGAME (Signal Jammer)', () => {
  const ambush = {
    activeHop: { fromNodeId: 'sol', toNodeId: 'proxima', remainingSeconds: 300, energyCost: 72 },
    minigames: {
      attempts: {},
      lastAssist: null,
      active: {
        kind: 'SIGNAL_JAMMER' as const,
        key: 'phases::jammer::1',
        attempt: 1,
        traits: MINIGAME_DEFS.SIGNAL_JAMMER.traits,
      },
    },
  };
  const carrier = jammerConfigFor('phases::jammer::1').wave;
  const playerActions = () => dispatch.mock.calls.map(([a]) => a).filter((a) => a.type !== 'TICK');

  it('opens on Instructions with the stakes, then plays chromeless with no dock', async () => {
    await renderMinigame({ ...ambush, cargo: { Fe: 3 } });
    expect(screen.getByTestId('app-shell')).toHaveAttribute('data-screen-chrome', 'none');
    expect(screen.queryByTestId('top-hud-bar')).not.toBeInTheDocument();
    expect(screen.getByTestId('minigame-instructions')).toHaveTextContent('Pirate Interception!');
    expect(screen.getByText(/half of your most valuable stack/)).toBeInTheDocument();
    expect(screen.queryByRole('slider', { name: 'Jammer frequency' })).not.toBeInTheDocument();
    await userEvent.click(stageButton('Start Jamming'));
    expect(screen.getByTestId('app-shell')).toHaveAttribute('data-screen-chrome', 'none');
    expect(screen.queryByTestId('top-hud-bar')).not.toBeInTheDocument();
    expect(screen.queryByTestId('fullscreen-stage-dock')).not.toBeInTheDocument();
    expect(screen.queryByText('Pirate Interception!')).not.toBeInTheDocument();
    expect(await screen.findByRole('progressbar', { name: 'Jamming window' })).toBeInTheDocument();
    expect(await screen.findByText('10.0s')).toBeInTheDocument();
  });

  it('shows the seeded carrier and a flat jammer', async () => {
    await renderMinigame(ambush);
    await userEvent.click(stageButton('Start Jamming'));
    expect(
      screen.getByText(
        `Red: ${carrier.frequencyTenths / 10} Hz · ${carrier.amplitudePercent}% amplitude`
      )
    ).toBeInTheDocument();
    expect(screen.getByText('Green: flat')).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: 'Jammer frequency' })).toHaveValue('1');
  });

  it('moving a jammer slider is logged by the run, not dispatched to the reducer', async () => {
    await renderMinigame(ambush);
    await userEvent.click(stageButton('Start Jamming'));
    await userEvent.click(screen.getByRole('button', { name: 'Increase Jammer frequency' }));
    expect(screen.getByRole('slider', { name: 'Jammer frequency' })).toHaveValue('1.1');
    expect(playerActions()).toEqual([]);
  });

  it('offers no flip and no exit during play (the engine still accepts MINIGAME_ASSIST)', async () => {
    await renderMinigame({ ...ambush, cargo: { Fe: 3 } });
    await userEvent.click(stageButton('Start Jamming'));
    expect(screen.queryByRole('button', { name: /Flip a Quark/ })).not.toBeInTheDocument();
    expect(playerActions()).toEqual([]);
  });
});

describe('PIRATE_LOSS', () => {
  it('shows the loss screen and Continue Transit acknowledges it', async () => {
    renderPhase('PIRATE_LOSS', { cargo: { Fe: 1 } });
    expect(screen.getByText('Pirate Loss')).toBeInTheDocument();
    expect(hud()).toHaveTextContent('Cargo Lost');
    expectNoWip();
    await userEvent.click(dockButton('Continue Transit'));
    // The engine decides the toll; the shell names no cargo.
    expect(dispatch).toHaveBeenCalledWith({ type: 'ACKNOWLEDGE_PIRATE_LOSS', payload: {} });
  });

  it('lists only the toll the engine will take, not the whole hold', () => {
    renderPhase('PIRATE_LOSS', { cargo: { Fe: 10, Au: 4 } });
    // Au is the most valuable stack: half (2 of 4) is stolen; Fe is untouched.
    const stolen = screen.getByText('Stolen Cargo').parentElement as HTMLElement;
    expect(stolen).toHaveTextContent('Au');
    expect(stolen).toHaveTextContent('2');
    expect(stolen).not.toHaveTextContent('Fe');
  });
});

describe('END_GAME', () => {
  it('offers Endless Mode / New Run and omits WIP Inspect Full Codex', async () => {
    renderPhase('END_GAME', {
      discoveredElementIds: Array.from({ length: 118 }, (_, i) => i + 1),
    });
    expect(screen.getByText('CODEX COMPLETE')).toBeInTheDocument();
    expect(screen.queryByText('Inspect Full Codex')).not.toBeInTheDocument();
    expectNoWip();
    await userEvent.click(dockButton('Continue in Endless Play Mode'));
    await userEvent.click(dockButton('Start New Run…'));
    expect(dispatch).not.toHaveBeenCalledWith({ type: 'RESET_NEW_RUN' });
    await userEvent.click(screen.getByRole('button', { name: 'Erase & start new run' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'CONTINUE_ENDLESS_MODE' });
    expect(dispatch).toHaveBeenCalledWith({ type: 'RESET_NEW_RUN' });
  });
});
