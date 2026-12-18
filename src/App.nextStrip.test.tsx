/**
 * Next strip end to end through the App shell (jsdom): shown above the action dock by
 * default, driven by game state, hidden on the install gate, and hidden/shown by the
 * Game tab's 'Show Next Step' toggle.
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { openGameTabPanel } from '@/test/gameTab';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GamePhase } from '@/engine/gameStateMachine.types';
import { deepFreeze } from '@/test/deepFreeze';
import { withTutorialOff } from '@/test/tutorialFixtures';

vi.mock('@/hooks/usePersistentGame', () => ({ usePersistentGame: vi.fn() }));

import { usePersistentGame } from '@/hooks/usePersistentGame';
import { App } from '@/App';

function renderPhase(gamePhase: GamePhase) {
  vi.mocked(usePersistentGame).mockReturnValue({
    state: deepFreeze({ ...withTutorialOff(createInitialGameState('test-seed')), gamePhase }),
    dispatch: vi.fn(),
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

describe('Next strip', () => {
  it('shows a state-derived step above the action dock by default', () => {
    renderPhase('STAR_SYSTEM_HUB');
    const strip = screen.getByTestId('objective-strip');
    expect(strip).toHaveTextContent('NEXT');
    expect(strip.nextElementSibling).toBe(screen.getByTestId('screen-action-dock'));
  });

  it('Game tab: hides and re-shows the strip', async () => {
    renderPhase('STAR_SYSTEM_HUB');
    const sheet = await openGameTabPanel('Game');
    const toggle = await within(sheet).findByRole('switch', { name: 'Show Next Step' });
    await userEvent.click(toggle);
    expect(screen.queryByTestId('objective-strip')).not.toBeInTheDocument();
    await userEvent.click(toggle);
    expect(screen.getByTestId('objective-strip')).toBeInTheDocument();
  });

  it('is not shown on the install gate', () => {
    renderPhase('INSTALL_GATE');
    expect(screen.queryByTestId('objective-strip')).not.toBeInTheDocument();
  });
});
