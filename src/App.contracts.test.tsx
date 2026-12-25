/**
 * Job Board end to end through the App shell (jsdom): the fog-of-war board, accepting and
 * completing contracts, the expiry warning in the help slot, the Log alert + unread badge,
 * and the offline summary in WelcomeBackModal.
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createInitialGameState, type GameState } from '@/engine/gameStateMachine';
import type { ActiveContract, ExpiredContractNotice } from '@/engine/gameStateMachine.types';
import { getAvailableContractsForPort } from '@/engine/contractEngine';
import { dueInLabel } from '@/lib/contractDecision';
import type { OfflineResolution } from '@/engine/offlineProgression';
import { deepFreeze } from '@/test/deepFreeze';
import { withTutorialOff } from '@/test/tutorialFixtures';

vi.mock('@/hooks/usePersistentGame', () => ({ usePersistentGame: vi.fn() }));

import { usePersistentGame } from '@/hooks/usePersistentGame';
import { App } from '@/App';

const WORLD = withTutorialOff(createInitialGameState('test-seed'));
const VISIBLE = getAvailableContractsForPort(WORLD, 'sol');
// A passenger order: it needs no cargo, so the delivery tests don't depend on the hold.
const NEIGHBOR = VISIBLE.find((c) => c.kind === 'passenger') ?? VISIBLE[0];
const NEIGHBOR_NAME = WORLD.universeNodes[NEIGHBOR.destinationSystemId].name;

const NOTICE: ExpiredContractNotice = {
  id: 'job-sol-3',
  kind: 'passenger',
  title: 'Amara Okafor',
  originSystemId: 'sol',
  destinationSystemId: NEIGHBOR.destinationSystemId,
  depositCredits: 48,
  bidCredits: 480,
  expiredAtTick: 90,
};

const held = (): ActiveContract => ({
  ...NEIGHBOR,
  acceptedAtElapsedSeconds: 0,
  remainingSeconds: 125,
});

interface RenderOptions {
  overrides?: Partial<GameState>;
  entries?: unknown[];
  welcomeBack?: OfflineResolution | null;
}

function renderApp({ overrides = {}, entries = [], welcomeBack = null }: RenderOptions = {}) {
  const dispatch = vi.fn();
  vi.mocked(usePersistentGame).mockReturnValue({
    state: deepFreeze({ ...WORLD, gamePhase: 'SPACEPORT_WELCOME', ...overrides }),
    dispatch,
    hydrated: true,
    welcomeBack,
    acknowledgeWelcomeBack: vi.fn(),
    exportSave: () => '{}',
    importSave: () => false,
    getLogSnapshotSync: () => ({
      entries: entries as never[],
      errors: [],
      initialSnapshot: null,
    }),
    copyLogs: vi.fn(),
    copyError: vi.fn(),
    getDiagnosticBundle: () => '',
  });
  render(<App />);
  return dispatch;
}

const expiryEntry = {
  seq: 1,
  timestampMs: Date.now() - 1000,
  action: { type: 'TICK', payload: { deltaMs: 1000, deltaSeconds: 1 } },
  fromPhase: 'STAR_SYSTEM_HUB',
  toPhase: 'STAR_SYSTEM_HUB',
  stateDiff: { recentExpiredContracts: { prev: [], next: [NOTICE] } },
};

describe('Spaceport welcome → Job Board', () => {
  it('offers a Job Board button that dispatches ENTER_JOB_BOARD', async () => {
    const dispatch = renderApp();
    await userEvent.click(screen.getByRole('button', { name: /Job Board/ }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'ENTER_JOB_BOARD' });
  });

  it('shows a delivery card for a ready contract, with a Job Board tile beside it', async () => {
    const dispatch = renderApp({
      overrides: { currentLocationId: NEIGHBOR.destinationSystemId, activeContracts: [held()] },
    });
    expect(screen.getByRole('button', { name: /^Job Board/ })).toBeInTheDocument();
    const payout = NEIGHBOR.bidCredits + NEIGHBOR.depositCredits;
    await userEvent.click(
      screen.getByRole('button', { name: `Complete Delivery (+${payout} CR)` })
    );
    expect(dispatch).toHaveBeenCalledWith({
      type: 'COMPLETE_CONTRACT',
      payload: { contractId: NEIGHBOR.id },
    });
  });
});

describe('Job Board screen', () => {
  const board = (o: Partial<GameState> = {}) =>
    renderApp({ overrides: { gamePhase: 'SPACEPORT_JOB_BOARD', credits: 500, ...o } });

  it('lists only fog-of-war visible contracts and the unlock hint', () => {
    board();
    expect(within(screen.getByTestId('top-hud-bar')).getByText('Job Board')).toBeInTheDocument();
    expect(screen.getAllByTestId(/^contract-listing-/)).toHaveLength(VISIBLE.length);
    expect(screen.getByText(/unlock longer trips and bigger payouts/)).toBeInTheDocument();
    expect(screen.getByText('Active Contracts (0 / 4)')).toBeInTheDocument();
  });

  it('ends each listing with every hop from this port to its destination', () => {
    board();
    const route = screen.getByTestId(`contract-route-${NEIGHBOR.id}`);
    expect(route).toHaveTextContent(`Sol → ${NEIGHBOR_NAME}`);
  });

  it('answers worth-it and can-I-make-it on the card, and Accept dispatches ACCEPT_CONTRACT', async () => {
    const dispatch = board();
    const card = screen.getByTestId(`contract-listing-${NEIGHBOR.id}`);
    expect(within(card).getByText(`+${NEIGHBOR.bidCredits} CR`)).toBeInTheDocument();
    expect(within(card).getByText(/CR\/EN$/)).toBeInTheDocument();
    expect(within(card).getByText(/ trip · /)).toBeInTheDocument();
    await userEvent.click(
      within(card).getByRole('button', { name: `Accept · deposit ${NEIGHBOR.depositCredits} CR` })
    );
    expect(dispatch).toHaveBeenCalledWith({
      type: 'ACCEPT_CONTRACT',
      payload: { contract: NEIGHBOR },
    });
  });

  it('Back to Spaceport dispatches LEAVE_JOB_BOARD', async () => {
    const dispatch = board();
    await userEvent.click(screen.getByRole('button', { name: 'Back to Spaceport' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'LEAVE_JOB_BOARD' });
  });

  it('disables Accept with a reason when the deposit is unaffordable', () => {
    board({ credits: 0 });
    const card = screen.getByTestId(`contract-listing-${NEIGHBOR.id}`);
    expect(within(card).getByRole('button', { name: /^Accept/ })).toBeDisabled();
    expect(within(card).getByText(/more CR for the deposit/)).toBeInTheDocument();
  });

  it('disables Accept at four active contracts', () => {
    const slots = [1, 2, 3, 4].map((n) => ({ ...held(), id: `held-${n}` }));
    board({ activeContracts: slots });
    const card = screen.getByTestId(`contract-listing-${NEIGHBOR.id}`);
    expect(within(card).getByRole('button', { name: /^Accept/ })).toBeDisabled();
    expect(within(card).getByText(/contract slots are in use/)).toBeInTheDocument();
  });

  it('re-sorts the cards when a sort pill is chosen', async () => {
    board();
    const order = () =>
      screen.getAllByTestId(/^contract-listing-/).map((el) => el.dataset.testid ?? '');
    const bestFirst = order();
    await userEvent.click(screen.getByRole('radio', { name: 'Soonest' }));
    expect(order()).toHaveLength(bestFirst.length);
    expect(screen.getByRole('radio', { name: 'Soonest' })).toBeChecked();
  });

  it('words every listing with plain tags and its deposit', () => {
    board();
    for (const listing of VISIBLE) {
      const row = screen.getByTestId(`contract-listing-${listing.id}`);
      expect(row).toHaveTextContent(dueInLabel(listing.timeLimitSeconds));
      expect(row).toHaveTextContent(`deposit ${listing.depositCredits} CR`);
    }
  });

  it('shows "No deadline" instead of a countdown for an untimed contract', () => {
    const untimed: ActiveContract = {
      ...held(),
      timeLimitSeconds: null,
      remainingSeconds: null,
      deadlineBucket: 'untimed',
    };
    board({ currentLocationId: NEIGHBOR.destinationSystemId, activeContracts: [untimed] });
    const card = screen.getByTestId(`active-contract-${NEIGHBOR.id}`);
    expect(within(card).getByTestId('contract-countdown')).toHaveTextContent('No deadline');
    expect(within(card).getByRole('button', { name: /Complete Delivery/ })).toBeEnabled();
  });

  it('shows active contracts with a live countdown and a gated Complete Delivery', () => {
    const element: ActiveContract = {
      ...held(),
      kind: 'element_supply',
      passengerName: undefined,
      elementSymbol: 'Fe',
      elementQuantity: 5,
      remainingSeconds: 3725,
    };
    board({
      currentLocationId: NEIGHBOR.destinationSystemId,
      activeContracts: [element],
      cargo: { Fe: 2 },
    });
    const card = screen.getByTestId(`active-contract-${NEIGHBOR.id}`);
    expect(within(card).getByTestId('contract-countdown')).toHaveTextContent('1h 2m 5s');
    expect(within(card).getByRole('button', { name: /Complete Delivery/ })).toBeDisabled();
    expect(within(card).getByText('Not enough units in cargo')).toBeInTheDocument();
  });
});

describe('Hub delivery', () => {
  const PAYOUT = NEIGHBOR.bidCredits + NEIGHBOR.depositCredits;
  const atDestination = (over: Partial<GameState> = {}) => ({
    gamePhase: 'STAR_SYSTEM_HUB' as const,
    currentLocationId: NEIGHBOR.destinationSystemId,
    activeContracts: [held()],
    ...over,
  });

  it('offers one Deliver cue on the system hub of a Spaceport-less destination', async () => {
    const dispatch = renderApp({ overrides: atDestination() });
    expect(screen.queryByRole('button', { name: /Complete Delivery/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: `Deliver 1 · +${PAYOUT} CR` }));
    expect(dispatch).toHaveBeenCalledWith({
      type: 'COMPLETE_CONTRACT',
      payload: { contractId: NEIGHBOR.id },
    });
  });

  it('shows no cue, tray or toggle while nothing is due here', () => {
    renderApp({ overrides: atDestination({ currentLocationId: 'sol' }) });
    expect(screen.queryByRole('button', { name: /^Deliver / })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Probes/ })).not.toBeInTheDocument();
    expect(screen.queryByTestId('hub-tools-tray')).not.toBeInTheDocument();
  });

  it('shows no cue for a supply order the hold cannot fill', () => {
    const supply: ActiveContract = {
      ...held(),
      kind: 'element_supply',
      passengerName: undefined,
      elementSymbol: 'Fe',
      elementQuantity: 5,
    };
    renderApp({ overrides: atDestination({ activeContracts: [supply], cargo: { Fe: 2 } }) });
    expect(screen.queryByRole('button', { name: /^Deliver / })).not.toBeInTheDocument();
  });
});

describe('Missions ▸ Next delivery', () => {
  async function openNext() {
    const drawer = screen.getByTestId('bottom-drawer');
    await userEvent.click(within(drawer).getByRole('tab', { name: 'Missions' }));
    await userEvent.click(within(drawer).getByRole('radio', { name: 'Next' }));
    return drawer;
  }

  it('completes a due delivery from the Next sub-tab', async () => {
    const dispatch = renderApp({
      overrides: {
        gamePhase: 'STAR_SYSTEM_HUB',
        currentLocationId: NEIGHBOR.destinationSystemId,
        activeContracts: [held()],
      },
    });
    const drawer = await openNext();
    await userEvent.click(within(drawer).getByRole('button', { name: /^Complete Delivery/ }));
    expect(dispatch).toHaveBeenCalledWith({
      type: 'COMPLETE_CONTRACT',
      payload: { contractId: NEIGHBOR.id },
    });
  });

  it('offers no Complete Delivery for a contract bound elsewhere', async () => {
    renderApp({ overrides: { activeContracts: [held()] } });
    const drawer = await openNext();
    expect(within(drawer).queryByRole('button', { name: /^Complete Delivery/ })).toBeNull();
  });

  it('opens at Next, not Milestones, when the NEXT bar asks to deliver', async () => {
    renderApp({
      overrides: {
        gamePhase: 'STAR_SYSTEM_HUB',
        currentLocationId: NEIGHBOR.destinationSystemId,
        activeContracts: [held()],
      },
    });
    await userEvent.click(
      screen.getByRole('button', { name: /^Next step: Deliver your contract/ })
    );
    const sheet = screen.getByRole('dialog', { name: 'Deliver your contract' });
    expect(sheet).toHaveTextContent('Open Missions, then Next');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Open Missions' }));
    const drawer = screen.getByTestId('bottom-drawer');
    expect(within(drawer).getByRole('radio', { name: 'Next' })).toBeChecked();
    expect(within(drawer).getByRole('button', { name: /^Complete Delivery/ })).toBeEnabled();
  });
});

describe('Cargo tab', () => {
  it('lists active contracts under Missions, never in the hold (passengers are not cargo)', async () => {
    renderApp({ overrides: { activeContracts: [held()] } });
    const drawer = screen.getByTestId('bottom-drawer');
    await userEvent.click(within(drawer).getByRole('tab', { name: 'Hold' }));
    expect(within(drawer).getByText('Hold Empty')).toBeInTheDocument();
    expect(within(drawer).queryByText(/Active Contracts/)).not.toBeInTheDocument();
    await userEvent.click(within(drawer).getByRole('tab', { name: 'Missions' }));
    await userEvent.click(within(drawer).getByRole('radio', { name: 'Next' }));
    expect(within(drawer).getByText('Active Contracts (1 / 4)')).toBeInTheDocument();
  });

  it('leaves the contracts to the Job Board screen while it is open (Missions omits them)', async () => {
    renderApp({ overrides: { gamePhase: 'SPACEPORT_JOB_BOARD', activeContracts: [held()] } });
    const drawer = screen.getByTestId('bottom-drawer');
    await userEvent.click(within(drawer).getByRole('tab', { name: 'Missions' }));
    expect(screen.getAllByText('Active Contracts (1 / 4)')).toHaveLength(1);
    expect(within(drawer).queryByText(/Active Contracts/)).not.toBeInTheDocument();
  });
});

describe('Contract route on the star map', () => {
  const focusedLanes = () =>
    within(screen.getByTestId('star-map-canvas'))
      .queryAllByTestId(/^route-edge-/)
      .filter((lane) => lane.getAttribute('data-focus') === 'true');
  const focusRings = () =>
    within(screen.getByTestId('star-map-canvas')).queryAllByTestId('focus-destination-ring');

  it('picking an offer on the Job Board highlights the shortest path to its destination, and again clears it', async () => {
    renderApp({ overrides: { gamePhase: 'SPACEPORT_JOB_BOARD', credits: 500 } });
    expect(focusedLanes()).toHaveLength(0);
    const card = screen.getByTestId(`contract-listing-${NEIGHBOR.id}`);
    await userEvent.click(
      within(card).getByRole('button', { name: `Show route to ${NEIGHBOR_NAME} on the map` })
    );
    expect(focusedLanes().length).toBeGreaterThan(0);
    expect(focusRings()).toHaveLength(1);
    await userEvent.click(
      within(card).getByRole('button', { name: `Hide route to ${NEIGHBOR_NAME} on the map` })
    );
    expect(focusedLanes()).toHaveLength(0);
  });

  it('picking an accepted contract in the Missions Next list highlights its path too', async () => {
    renderApp({ overrides: { gamePhase: 'STAR_SYSTEM_HUB', activeContracts: [held()] } });
    const drawer = screen.getByTestId('bottom-drawer');
    await userEvent.click(within(drawer).getByRole('tab', { name: 'Missions' }));
    await userEvent.click(within(drawer).getByRole('radio', { name: 'Next' }));
    await userEvent.click(
      within(drawer).getByRole('button', { name: `Show route to ${NEIGHBOR_NAME} on the map` })
    );
    expect(focusedLanes().length).toBeGreaterThan(0);
    expect(focusRings()).toHaveLength(1);
  });
});

describe('Contract expiry alert', () => {
  const expired = { recentExpiredContracts: [NOTICE] };

  it('replaces the Next strip with a dismissible warning carrying every detail', async () => {
    const dispatch = renderApp({ overrides: { ...expired, gamePhase: 'STAR_SYSTEM_HUB' } });
    const alert = screen.getByRole('alert');
    expect(screen.getByTestId('help-bar')).toBe(alert);
    expect(alert).toHaveTextContent('Amara Okafor');
    expect(alert).toHaveTextContent(`Sol → ${NEIGHBOR_NAME}`);
    expect(alert).toHaveTextContent('Deposit forfeited: -48 CR');
    expect(alert).toHaveTextContent('Contract value: 480 CR');
    expect(alert).toHaveTextContent('0/4 active');
    expect(alert.nextElementSibling).toBe(screen.getByTestId('screen-action-dock'));
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss contract alert' }));
    expect(dispatch).toHaveBeenCalledWith({
      type: 'DISMISS_EXPIRED_CONTRACT_NOTICE',
      payload: { contractId: NOTICE.id },
    });
  });

  it('shows how many more notices are waiting', () => {
    renderApp({ overrides: { recentExpiredContracts: [{ ...NOTICE, id: 'a' }, NOTICE] } });
    expect(screen.getByRole('alert')).toHaveTextContent('(+1 more)');
  });

  it('is not a cross-screen modal: no dialog, and the HUD carries no banner', () => {
    renderApp({ overrides: expired });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(within(screen.getByTestId('top-hud-bar')).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('is absent when nothing expired', () => {
    renderApp();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('logs a high-priority CONTRACT_EXPIRED entry and badges the Comms tab until the Log is opened', async () => {
    renderApp({ overrides: expired, entries: [expiryEntry] });
    const drawer = screen.getByTestId('bottom-drawer');
    expect(within(drawer).getByTestId('comms-badge')).toHaveTextContent('1');
    await userEvent.click(within(drawer).getByRole('tab', { name: 'Comms' }));
    await userEvent.click(within(drawer).getByRole('radio', { name: 'Log' }));
    const entry = within(drawer).getByTestId('contract-alert-entry');
    expect(entry).toHaveTextContent('Contract Expired');
    expect(entry).not.toHaveTextContent('_');
    expect(entry).toHaveTextContent('Amara Okafor');
    expect(entry).toHaveTextContent(`Sol → ${NEIGHBOR_NAME}`);
    expect(entry).toHaveTextContent('Deposit forfeited: -48 CR');
    expect(entry).toHaveTextContent('Contract value: 480 CR');
    expect(within(drawer).queryByTestId('comms-badge')).not.toBeInTheDocument();
    // Leaving the tab marks the alert read, so the badge stays cleared.
    await userEvent.click(within(drawer).getByRole('tab', { name: 'Hold' }));
    expect(within(drawer).queryByTestId('comms-badge')).not.toBeInTheDocument();
    // The Log alert can be cleared with its own dismiss button.
    await userEvent.click(within(drawer).getByRole('tab', { name: 'Comms' }));
    await userEvent.click(within(drawer).getByRole('radio', { name: 'Log' }));
    await userEvent.click(
      within(within(drawer).getByTestId('contract-alert-entry')).getByRole('button', {
        name: 'Dismiss contract alert',
      })
    );
    expect(within(drawer).queryByTestId('contract-alert-entry')).not.toBeInTheDocument();
  });
});

describe('WelcomeBackModal offline expiry', () => {
  it('lists each contract that expired while away', () => {
    const resolution: OfflineResolution = {
      state: createInitialGameState('test-seed'),
      showWelcomeBack: true,
      elapsedMs: 3_600_000,
      elapsedSeconds: 3600,
      summary: { energyRecharged: 0, expiredContracts: [NOTICE] },
    };
    renderApp({ welcomeBack: resolution });
    const list = screen.getByTestId('welcome-back-lost');
    expect(list).toHaveTextContent('Amara Okafor');
    expect(list).toHaveTextContent(`Sol → ${NEIGHBOR_NAME}`);
    expect(list).toHaveTextContent('Deposit forfeited -48 CR');
    expect(list).toHaveTextContent('Payout missed 480 CR');
    expect(screen.getByRole('region', { name: 'Lost' })).toBeInTheDocument();
  });
});
