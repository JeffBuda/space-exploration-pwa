/**
 * The first-discovery reveal is an App-level overlay: it shows for `lastDiscovery`, closes through
 * `ACK_DISCOVERY` only, and never covers the welcome-back panel or the victory screen.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { deepFreeze } from '@/test/deepFreeze';
import { stubCanvasContext } from '@/test/fakeCanvas';
import { withTutorialOff } from '@/test/tutorialFixtures';

vi.mock('@/hooks/usePersistentGame', () => ({ usePersistentGame: vi.fn() }));

import { usePersistentGame } from '@/hooks/usePersistentGame';
import { App } from '@/App';

const dispatch = vi.fn<(action: GameAction) => void>();
const BASE = withTutorialOff(createInitialGameState('discovery-ui-seed'));
const FOUND = { symbol: 'Fe', atomicNumber: 26, source: 'MINING' } as const;

function renderApp(overrides: Partial<GameState>) {
  stubCanvasContext();
  vi.mocked(usePersistentGame).mockReturnValue({
    state: deepFreeze({
      ...BASE,
      gamePhase: 'LANDED_MINING',
      miningElement: 'Fe',
      discoveredElementIds: [26],
      ...overrides,
    }),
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

/** Dispatches other than the tick loop's own TICKs. */
const acks = () => dispatch.mock.calls.map(([a]) => a).filter((a) => a.type !== 'TICK');

beforeEach(() => {
  dispatch.mockReset();
});

describe('discovery reveal', () => {
  it('shows for a pending first discovery', () => {
    renderApp({ lastDiscovery: FOUND });
    expect(screen.getByRole('dialog', { name: 'New element discovered' })).toBeInTheDocument();
    expect(screen.getByText('Codex 1 / 118')).toBeInTheDocument();
  });

  it('does not show without one', () => {
    renderApp({ lastDiscovery: null });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('does not cover the victory screen', () => {
    renderApp({ gamePhase: 'END_GAME', lastDiscovery: FOUND });
    expect(screen.queryByRole('dialog', { name: 'New element discovered' })).toBeNull();
  });

  it('Keep mining acknowledges once and dispatches nothing else', async () => {
    renderApp({ lastDiscovery: FOUND });
    await userEvent.click(screen.getByRole('button', { name: 'Keep mining' }));
    expect(acks()).toEqual([{ type: 'ACK_DISCOVERY' }]);
  });

  it('View Codex acknowledges once and opens Missions', async () => {
    renderApp({ lastDiscovery: FOUND });
    await userEvent.click(screen.getByRole('button', { name: 'View Codex' }));
    expect(acks()).toEqual([{ type: 'ACK_DISCOVERY' }]);
    expect(screen.getByRole('tab', { name: /Missions/, hidden: true })).toHaveAttribute(
      'aria-selected',
      'true'
    );
  });
});
