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
    state: deepFreeze({ ...createInitialGameState('test-seed'), gamePhase: 'STAR_SYSTEM_HUB' }),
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

async function openDrawerTab(name: string) {
  const drawer = screen.getByTestId('bottom-drawer');
  const isOpen = within(drawer).queryByRole('button', { name: 'Collapse drawer' }) !== null;
  const tab = within(drawer).getByRole('tab', { name });
  // Pressing a tab opens a collapsed drawer; pressing the active tab of an open one collapses it.
  if (!(isOpen && tab.getAttribute('aria-selected') === 'true')) await userEvent.click(tab);
  return drawer;
}

const wipBadges = () => screen.queryAllByText('WIP', { exact: true });

describe('Show WIP Features toggle', () => {
  it('Debug tab: toggle starts off, flips on/off, never hides verified log controls', async () => {
    renderHub([LOG_ENTRY]);
    const drawer = await openDrawerTab('Debug');
    const toggle = within(drawer).getByRole('switch', { name: 'Show WIP Features' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(
      within(drawer).getByText('Default: Verified features only (in-memory session toggle)')
    ).toBeInTheDocument();

    const logTab = within(drawer).getByRole('tab', { name: 'Debug Log' });
    expect(logTab).not.toHaveTextContent('WIP');
    expect(wipBadges()).toHaveLength(0);

    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-checked', 'false');

    await userEvent.click(logTab);
    expect(within(drawer).getByText('Copy Logs')).toBeInTheDocument();
    expect(wipBadges()).toHaveLength(0);
  });

  it('Debug Log tab: an empty log shows Log Empty with no WIP badges', async () => {
    renderHub();
    const drawer = await openDrawerTab('Debug Log');
    expect(within(drawer).getByText('Log Empty')).toBeInTheDocument();
    expect(wipBadges()).toHaveLength(0);
  });

  it('Game tab: WIP controls are hidden by default and follow the toggle', async () => {
    renderHub();
    const drawer = await openDrawerTab('Game');
    const wipLabels = ['View Game Guide', 'iOS Install Guide', 'Force UI Update (Preserve Save)'];
    for (const label of wipLabels) {
      expect(within(drawer).queryByText(label)).not.toBeInTheDocument();
    }
    expect(within(drawer).getByText('Export Save')).toBeInTheDocument();
    expect(within(drawer).getByText('Import Save')).toBeInTheDocument();
    expect(wipBadges()).toHaveLength(0);

    await userEvent.click(within(drawer).getByRole('tab', { name: 'Debug' }));
    await userEvent.click(within(drawer).getByRole('switch', { name: 'Show WIP Features' }));
    await userEvent.click(within(drawer).getByRole('tab', { name: 'Game' }));
    for (const label of wipLabels) {
      expect(within(drawer).getByText(label)).toBeInTheDocument();
    }

    await userEvent.click(within(drawer).getByRole('tab', { name: 'Debug' }));
    await userEvent.click(within(drawer).getByRole('switch', { name: 'Show WIP Features' }));
    await userEvent.click(within(drawer).getByRole('tab', { name: 'Game' }));
    for (const label of wipLabels) {
      expect(within(drawer).queryByText(label)).not.toBeInTheDocument();
    }
    expect(wipBadges()).toHaveLength(0);
  });
});
