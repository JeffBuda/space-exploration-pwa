/**
 * The Next? pill end to end through the App shell (jsdom): in the HUD by default, driven by
 * game state, hidden on the install gate, and hidden/shown by the Game tab's 'Show Next Step'
 * toggle. Tapping it opens the modal that names the step.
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

describe('Next? pill', () => {
  it('sits in the HUD by default and opens a modal naming the state-derived step', async () => {
    renderPhase('STAR_SYSTEM_HUB');
    const pill = screen.getByTestId('hud-next-button');
    expect(screen.getByTestId('top-hud-bar')).toContainElement(pill);
    expect(pill).toHaveTextContent('Next?');
    expect(screen.queryByTestId('objective-strip')).not.toBeInTheDocument();
    const title = (pill.getAttribute('aria-label') ?? '').replace(/^Next step: /, '');
    expect(title).not.toBe('');
    await userEvent.click(pill);
    expect(screen.getByRole('dialog', { name: title })).toBeInTheDocument();
  });

  it('takes no row between the screen and the action dock', () => {
    renderPhase('STAR_SYSTEM_HUB');
    expect(screen.getByTestId('screen-main').nextElementSibling).toBe(
      screen.getByTestId('screen-action-dock')
    );
  });

  it('Game tab: hides and re-shows the pill', async () => {
    renderPhase('STAR_SYSTEM_HUB');
    const sheet = await openGameTabPanel('Game');
    const toggle = await within(sheet).findByRole('switch', { name: 'Show Next Step' });
    await userEvent.click(toggle);
    expect(screen.queryByTestId('hud-next-button')).not.toBeInTheDocument();
    await userEvent.click(toggle);
    expect(screen.getByTestId('hud-next-button')).toBeInTheDocument();
  });

  it('is not shown on the install gate', () => {
    renderPhase('INSTALL_GATE');
    expect(screen.queryByTestId('hud-next-button')).not.toBeInTheDocument();
  });
});
