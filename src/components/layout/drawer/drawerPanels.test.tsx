import type { MinigameKind } from '@/engine/minigames/minigame.types';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderDrawerPanel, type BottomDrawerTabData } from './drawerPanels';
import { noop } from '@/lib/noop';
import { INITIAL_MILESTONE_COUNTERS } from '@/engine/milestoneTracker';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { selectAchievementsViewModel } from '@/lib/achievements';

const debugData = (onStart: (kind: MinigameKind) => void): BottomDrawerTabData => ({
  minigameDebug: {
    games: [
      {
        kind: 'SOLDIERING_CIRCUIT',
        title: 'Soldiering',
        tuned: false,
        params: [],
      },
    ],
    onSetParam: vi.fn(),
    onStart,
    onReset: vi.fn(),
    prepareExport: () => Promise.resolve(new File(['{}'], 'x.json')),
  },
});

describe('the Developer panel', () => {
  it('leaves the menu when a practice run starts', async () => {
    const onStart = vi.fn();
    const onCollapse = vi.fn();
    render(<>{renderDrawerPanel('debug', debugData(onStart), onCollapse)}</>);
    await userEvent.click(await screen.findByRole('button', { name: 'Practice Soldiering' }));
    expect(onStart).toHaveBeenCalledWith('SOLDIERING_CIRCUIT');
    expect(onCollapse).toHaveBeenCalledTimes(1);
  });
});

describe('the Missions panels in the flat drawer', () => {
  const MISSIONS: BottomDrawerTabData = {
    achievementsViewModel: selectAchievementsViewModel({
      scannedBodyIds: [],
      discoveredElementIds: [],
      currentLocationId: 'sol',
      milestones: INITIAL_MILESTONE_COUNTERS,
      unlockedAchievementIds: [],
    }),
    discoveredElementIds: [1],
    whereNext: [
      {
        nodeId: 'kep',
        name: 'Kepler',
        energyCost: 4,
        newSymbols: ['He'],
        safety: { tone: 'success', label: '✓ Safe lanes' },
      },
    ],
    onGoToDestination: vi.fn(),
  };

  it('renders the Next and Elements panels on their own', () => {
    const { unmount } = render(<>{renderDrawerPanel('next', MISSIONS, noop)}</>);
    expect(screen.getByRole('region', { name: 'Where next?' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Discovery Codex' })).not.toBeInTheDocument();
    unmount();
    render(<>{renderDrawerPanel('elements', MISSIONS, noop)}</>);
    expect(screen.getByRole('region', { name: 'Discovery Codex' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Where next?' })).not.toBeInTheDocument();
  });

  it('renders the Drones panel when drones data is provided and null otherwise', () => {
    const { unmount } = render(<>{renderDrawerPanel('drones', {}, noop)}</>);
    expect(screen.queryByTestId('drones-tab')).not.toBeInTheDocument();
    unmount();
    render(
      <>
        {renderDrawerPanel(
          'drones',
          {
            drones: {
              state: createInitialGameState('drawer-panel-drones'),
              onUpdateProbeScript: vi.fn(),
              onClearProbeFault: vi.fn(),
            },
          },
          noop
        )}
      </>
    );
    expect(screen.getByTestId('drones-tab')).toBeInTheDocument();
  });
});
