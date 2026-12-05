/**
 * Help bar end to end through the App shell (jsdom): shown above the action dock by
 * default, driven by game state, and hidden/shown by the Debug tab's 'Show Help Bar' toggle.
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GamePhase } from '@/engine/gameStateMachine.types';
import { deepFreeze } from '@/test/deepFreeze';

vi.mock('@/hooks/usePersistentGame', () => ({ usePersistentGame: vi.fn() }));

import { usePersistentGame } from '@/hooks/usePersistentGame';
import { App } from '@/App';

function renderPhase(gamePhase: GamePhase) {
  vi.mocked(usePersistentGame).mockReturnValue({
    state: deepFreeze({ ...createInitialGameState('test-seed'), gamePhase }),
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

/** Opens the Debug tab once and returns a function that clicks its Show Help Bar switch. */
async function openHelpBarSwitch() {
  const drawer = screen.getByTestId('bottom-drawer');
  await userEvent.click(within(drawer).getByRole('tab', { name: 'Debug' }));
  return () => userEvent.click(within(drawer).getByRole('switch', { name: 'Show Help Bar' }));
}

describe('Help bar', () => {
  it('shows state-derived help above the action dock by default', () => {
    renderPhase('STAR_SYSTEM_HUB');
    const help = screen.getByTestId('help-bar');
    expect(help).toHaveTextContent('Star system.');
    expect(help.nextElementSibling).toBe(screen.getByTestId('screen-action-dock'));
  });

  it('Debug tab: hides and re-shows the help bar', async () => {
    renderPhase('STAR_SYSTEM_HUB');
    const clickSwitch = await openHelpBarSwitch();
    await clickSwitch();
    expect(screen.queryByTestId('help-bar')).not.toBeInTheDocument();
    await clickSwitch();
    expect(screen.getByTestId('help-bar')).toBeInTheDocument();
  });

  it('also shows on the install gate, with a working Debug toggle', async () => {
    renderPhase('INSTALL_GATE');
    expect(screen.getByTestId('help-bar')).toHaveTextContent('Home Screen');
    const clickSwitch = await openHelpBarSwitch();
    await clickSwitch();
    expect(screen.queryByTestId('help-bar')).not.toBeInTheDocument();
  });
});
