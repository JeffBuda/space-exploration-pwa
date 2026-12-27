import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { GameAction, GamePhase, GameState } from '@/engine/gameStateMachine.types';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { deepFreeze } from '@/test/deepFreeze';
import { stubCanvasContext } from '@/test/fakeCanvas';
import { withTutorialOff } from '@/test/tutorialFixtures';

vi.mock('@/hooks/usePersistentGame', () => ({ usePersistentGame: vi.fn() }));

import { usePersistentGame } from '@/hooks/usePersistentGame';
import { App } from '@/App';

const mockUsePersistentGame = vi.mocked(usePersistentGame);
const dispatch = vi.fn<(action: GameAction) => void>();
const BASE = withTutorialOff(createInitialGameState('test-seed'));
const BODY = (BASE.universeBodies.sol ?? []).find((b) => b.minableElements.length > 0);

function renderPhase(phase: GamePhase, overrides: Partial<GameState> = {}) {
  const state = deepFreeze({
    ...BASE,
    gamePhase: phase,
    credits: 100,
    currentEnergy: 100,
    selectedBodyId: BODY?.id ?? null,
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
}

const cyan = (root: HTMLElement) =>
  within(root)
    .queryAllByRole('button')
    .filter((b) => b.className.includes('bg-primary'))
    .map((b) => b.textContent?.trim());

const restoreCanvas = stubCanvasContext();
afterAll(restoreCanvas);
beforeEach(() => dispatch.mockReset());

const SHEET_PHASES = [
  'SPACEPORT_WELCOME',
  'SPACEPORT_MARKET',
  'SPACEPORT_JOB_BOARD',
  'SPACEPORT_BANK',
  'ORBITING_BODY',
  'LANDED_MINING',
  'PIRATE_LOSS',
] as const;

const LOCKED_PHASES = ['LANDED_MINING', 'PIRATE_LOSS'] as const;
const DISMISSIBLE_PHASES = SHEET_PHASES.filter(
  (phase) => !(LOCKED_PHASES as readonly GamePhase[]).includes(phase)
);

function renderSheetPhase(phase: GamePhase) {
  renderPhase(phase, phase === 'LANDED_MINING' ? { miningElement: 'Fe' } : {});
}

describe('every contextual sheet over the Star Map', () => {
  it.each(SHEET_PHASES)('%s keeps the HUD and the live map, and draws one sheet', (phase) => {
    renderSheetPhase(phase);
    expect(screen.getByTestId('top-hud-bar')).toBeInTheDocument();
    expect(screen.getByTestId('star-map-canvas')).toBeInTheDocument();
    expect(screen.getAllByTestId('phase-sheet')).toHaveLength(1);
    expect(screen.queryByTestId('route-tab')).not.toBeInTheDocument();
  });

  it.each(SHEET_PHASES)('%s has at most one cyan CTA, in its dock', (phase) => {
    renderSheetPhase(phase);
    const sheet = screen.getByTestId('phase-sheet');
    expect(cyan(sheet)).toHaveLength(1);
    expect(cyan(screen.getByTestId('screen-action-dock'))).toHaveLength(1);
  });

  it.each(SHEET_PHASES)('%s has no nested drawer or second dock', (phase) => {
    renderSheetPhase(phase);
    expect(screen.getAllByTestId('screen-action-dock')).toHaveLength(1);
    expect(screen.queryByTestId('bottom-drawer-header')).not.toBeInTheDocument();
  });

  it.each(SHEET_PHASES)('%s sizes every dock button for a thumb (48px)', (phase) => {
    renderSheetPhase(phase);
    expect(screen.getByTestId('screen-action-dock').className).toContain('[&_button]:min-h-[48px]');
  });
});

describe('dismissible sheets (Spaceport, orbit)', () => {
  it.each(DISMISSIBLE_PHASES)(
    '%s minimizes to a peek bar and gives the map back',
    async (phase) => {
      renderSheetPhase(phase);
      const sheet = within(screen.getByTestId('phase-sheet'));
      await userEvent.click(sheet.getByRole('button', { name: /^Minimize / }));
      expect(screen.queryByTestId('phase-sheet')).not.toBeInTheDocument();
      expect(screen.getByTestId('phase-sheet-peek')).toBeInTheDocument();
      expect(screen.getByTestId('star-map-canvas').closest('[inert]')).toBeNull();
      expect(dispatch).not.toHaveBeenCalled();
      await userEvent.click(within(screen.getByTestId('phase-sheet-peek')).getByRole('button'));
      expect(screen.getByTestId('phase-sheet')).toBeInTheDocument();
    }
  );

  it('a tap on the backdrop folds a Spaceport sheet away without leaving the phase', async () => {
    renderSheetPhase('SPACEPORT_MARKET');
    await userEvent.click(screen.getByTestId('phase-sheet-scrim'));
    expect(screen.getByTestId('phase-sheet-peek')).toBeInTheDocument();
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('the Star Map button in the Spaceport folds the sheet to reveal the map', async () => {
    renderSheetPhase('SPACEPORT_WELCOME');
    await userEvent.click(screen.getByRole('button', { name: /Star Map/ }));
    expect(screen.getByTestId('phase-sheet-peek')).toBeInTheDocument();
    expect(dispatch).not.toHaveBeenCalled();
  });
});

describe('locked loop sheets (mining, ambush loss)', () => {
  it.each(LOCKED_PHASES)('%s cannot be minimized or dismissed from the backdrop', async (phase) => {
    renderSheetPhase(phase);
    const sheet = screen.getByTestId('phase-sheet');
    expect(sheet).toHaveAttribute('data-locked', 'true');
    expect(within(sheet).queryByRole('button', { name: /^Minimize / })).not.toBeInTheDocument();
    await userEvent.click(screen.getByTestId('phase-sheet-scrim'));
    expect(screen.getByTestId('phase-sheet')).toBeInTheDocument();
    expect(screen.queryByTestId('phase-sheet-peek')).not.toBeInTheDocument();
  });

  it.each(LOCKED_PHASES)('%s leaves the map inert, with no mode switch to lock', (phase) => {
    renderSheetPhase(phase);
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'View' })).not.toBeInTheDocument();
    expect(screen.getByTestId('star-map-canvas').closest('[inert]')).not.toBeNull();
  });

  it.each(LOCKED_PHASES)('%s offers no way to engage warp', (phase) => {
    renderSheetPhase(phase);
    expect(screen.queryByRole('button', { name: /Begin Transit|Continue Route/ })).toBeNull();
  });

  it('mining says it is under way; the ambush loss says the ship is ambushed', () => {
    renderSheetPhase('LANDED_MINING');
    expect(within(screen.getByTestId('phase-sheet')).getByText('Mining')).toBeInTheDocument();
  });

  it('the ambush loss sheet names the ambush', () => {
    renderSheetPhase('PIRATE_LOSS');
    const sheet = within(screen.getByTestId('phase-sheet'));
    expect(sheet.getByRole('heading', { name: 'Pirate Ambush' })).toBeInTheDocument();
    expect(sheet.getByText('Ambushed')).toBeInTheDocument();
  });

  it('building a colony in orbit leaves the orbit sheet free to minimize, so the map shows the build', () => {
    renderPhase('ORBITING_BODY', {
      colonyEstablishments: [
        {
          bodyId: BODY?.id ?? '',
          progressSeconds: 0,
          establishedAtElapsedSeconds: 0,
        },
      ],
    });
    expect(screen.getByTestId('phase-sheet')).not.toHaveAttribute('data-locked');
    expect(screen.getByRole('button', { name: /^Minimize Orbiting/ })).toBeInTheDocument();
  });
});

describe('the hub dock and the transit stage', () => {
  it('the hub dock has no cyan CTA while nothing is charted or picked; a picked body’s sheet then holds the one', async () => {
    renderPhase('STAR_SYSTEM_HUB', {
      scannedSystemIds: [...BASE.scannedSystemIds, 'sol'],
      hackBots: [],
    });
    expect(screen.getAllByTestId('screen-action-dock')).toHaveLength(1);
    expect(cyan(screen.getByTestId('screen-action-dock'))).toEqual([]);
    expect(screen.queryByTestId('phase-sheet')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: `Inspect ${BODY?.name}` }));
    expect(cyan(screen.getByTestId('screen-action-dock'))).toEqual([]);
    const sheet = screen.getByRole('region', { name: `${BODY?.name} details` });
    expect(cyan(sheet)).toEqual([`Scan ${BODY?.name}`]);
  });

  it('the hub dock has one cyan CTA, Begin Transit, once a course is charted', () => {
    const lane = BASE.universeEdges.find((e) => e.sourceId === 'sol' || e.targetId === 'sol');
    const nextSystem = (lane?.sourceId === 'sol' ? lane.targetId : lane?.sourceId) ?? 'sol';
    renderPhase('STAR_SYSTEM_HUB', {
      scannedSystemIds: [...BASE.scannedSystemIds, 'sol'],
      revealedNodeIds: [...BASE.revealedNodeIds, nextSystem],
      activeRoute: [nextSystem],
      hackBots: [],
    });
    expect(cyan(screen.getByTestId('screen-action-dock'))).toEqual(['Begin Transit']);
  });

  it('inspecting never changes the phase: no phase action is dispatched until a commit CTA', async () => {
    renderPhase('STAR_SYSTEM_HUB', { scannedSystemIds: [...BASE.scannedSystemIds, 'sol'] });
    await userEvent.click(screen.getByRole('button', { name: `Inspect ${BODY?.name}` }));
    await userEvent.click(screen.getByRole('button', { name: `Close ${BODY?.name}` }));
    expect(dispatch.mock.calls.filter(([action]) => action.type !== 'TICK')).toEqual([]);
  });

  it('in transit the live map sits under the countdown, with the speed-up as the only CTA', () => {
    const hop = {
      fromNodeId: 'sol',
      toNodeId: Object.keys(BASE.universeNodes).find((id) => id !== 'sol') ?? 'sol',
      remainingSeconds: 60,
      totalSeconds: 60,
      energyCost: 4,
    };
    renderPhase('IN_TRANSIT', { activeHop: hop });
    expect(screen.getByTestId('star-map-canvas')).toBeInTheDocument();
    expect(screen.getByTestId('transit-info')).toBeInTheDocument();
    expect(screen.queryByTestId('phase-sheet')).not.toBeInTheDocument();
    expect(cyan(screen.getByTestId('screen-action-dock'))).toHaveLength(1);
  });
});
