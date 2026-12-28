/**
 * Show WIP Features toggle, end to end through the App shell (jsdom).
 * Replaces the two "Show WIP Features toggle (Debug drawer tab)" browser specs:
 * verified controls are always visible, genuinely WIP controls follow the
 * in-memory toggle, and no WIP badge ever leaks while the toggle is off.
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { LogEntry } from '@/lib/logStorage';
import { deepFreeze } from '@/test/deepFreeze';
import { withTutorialOff } from '@/test/tutorialFixtures';
import { openGameTabPanel, switchGameTabPanel } from '@/test/gameTab';

vi.mock('@/hooks/usePersistentGame', () => ({ usePersistentGame: vi.fn() }));

import { usePersistentGame } from '@/hooks/usePersistentGame';
import { App } from '@/App';

/** One raw state-transition entry so the verified Copy Logs control renders. */
const LOG_ENTRY: LogEntry = {
  seq: 1,
  timestampMs: 1_000,
  fromPhase: 'STAR_SYSTEM_HUB',
  toPhase: 'ORBITING_BODY',
  action: undefined,
  stateDiff: {},
};

function renderHub(entries: readonly LogEntry[] = []) {
  vi.mocked(usePersistentGame).mockReturnValue({
    state: deepFreeze({
      ...withTutorialOff(createInitialGameState('test-seed')),
      gamePhase: 'STAR_SYSTEM_HUB',
    }),
    dispatch: vi.fn(),
    hydrated: true,
    welcomeBack: null,
    acknowledgeWelcomeBack: vi.fn(),
    exportSave: () => '{}',
    importSave: () => false,
    getLogSnapshotSync: () => ({ entries, errors: [], initialSnapshot: null }),
    copyLogs: vi.fn(),
    copyError: vi.fn(),
    getDiagnosticBundle: () => '',
  });
  render(<App />);
}

async function openComms(channel: 'StarBot' | 'Log') {
  const drawer = screen.getByTestId('bottom-drawer');
  await userEvent.click(within(drawer).getByRole('tab', { name: 'Comms' }));
  await userEvent.click(within(drawer).getByRole('radio', { name: channel }));
  return drawer;
}

const wipBadges = () => screen.queryAllByText('WIP', { exact: true });

describe('Show WIP Features toggle', () => {
  it(
    'Game tab Developer channel: toggle starts off, flips on/off, never hides verified log controls',
    { timeout: 30_000 },
    async () => {
      renderHub([LOG_ENTRY]);
      const sheet = await openGameTabPanel('Developer');
      const toggle = await within(sheet).findByRole('switch', { name: 'Show WIP Features' });
      expect(toggle).toHaveAttribute('aria-checked', 'false');
      expect(
        within(sheet).getByText('Default: Verified features only (in-memory session toggle)')
      ).toBeInTheDocument();
      expect(wipBadges()).toHaveLength(0);

      await userEvent.click(toggle);
      expect(toggle).toHaveAttribute('aria-checked', 'true');
      await userEvent.click(toggle);
      expect(toggle).toHaveAttribute('aria-checked', 'false');

      const drawer = await openComms('Log');
      expect(within(drawer).getByRole('button', { name: 'Copy Logs' })).toBeInTheDocument();
      expect(within(drawer).getByRole('tab', { name: 'Comms' })).not.toHaveTextContent('WIP');
      expect(wipBadges()).toHaveLength(0);
    }
  );

  it('Log channel: an empty log shows Log Empty with no WIP badges', async () => {
    renderHub();
    const drawer = await openComms('Log');
    expect(within(drawer).getByText('Log Empty')).toBeInTheDocument();
    expect(wipBadges()).toHaveLength(0);
  });

  it('Game tab: WIP controls are hidden by default and follow the toggle', async () => {
    renderHub();
    const game = await openGameTabPanel('Game');
    const wipLabels = ['View Game Guide', 'iOS Install Guide'];
    for (const label of wipLabels) {
      expect(within(game).queryByText(label)).not.toBeInTheDocument();
    }
    await within(game).findByText('Export Save');
    expect(within(game).getByText('Import Save')).toBeInTheDocument();
    expect(within(game).getByText('Force UI Update (Preserve Save)')).toBeInTheDocument();
    expect(wipBadges()).toHaveLength(0);

    const flip = async () => {
      const dev = await switchGameTabPanel('Developer');
      await userEvent.click(await within(dev).findByRole('switch', { name: 'Show WIP Features' }));
      return switchGameTabPanel('Game');
    };
    const shown = await flip();
    await within(shown).findByText('View Game Guide');
    for (const label of wipLabels) {
      expect(within(shown).getByText(label)).toBeInTheDocument();
    }
    const hidden = await flip();
    for (const label of wipLabels) {
      expect(within(hidden).queryByText(label)).not.toBeInTheDocument();
    }
    expect(wipBadges()).toHaveLength(0);
  });
});
