import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { noop } from '@/lib/noop';
import { SCREEN_HELP_CONTENT, TAB_HELP_CONTENT } from '@/lib/screenHelpContent';
import type { DrawerTabId } from '@/lib/featureFlags';
import { Screen, type ScreenChrome } from './Screen';
import { ActionButton } from '@/components/elements/ActionButton';

/** A shell-owned StarBot draft, as `App` wires it from `useCopilotSession` above `Screen`. */
function ChatDraftScreen({ chrome }: { chrome?: ScreenChrome }) {
  const [draft, setDraft] = useState('');
  return (
    <Screen
      chrome={chrome}
      drawerState="fullscreen"
      activeTab="chat"
      drawerData={{
        chat: {
          messages: [],
          pendingMessageId: null,
          onSend: noop,
          onConfirm: noop,
          onCancel: noop,
          onCopyChatLog: noop,
          copyFallbackText: null,
          onDismissCopyFallback: noop,
          draft,
          onDraftChange: setDraft,
        },
      }}
    >
      <p>content</p>
    </Screen>
  );
}

describe('Screen shell', () => {
  it('titles the HUD from hudTitle and shows the location beside it', () => {
    render(
      <Screen hudTitle="Landing Approach" systemName="Sol" credits={42} energy={7}>
        <p>content</p>
      </Screen>
    );
    const hud = screen.getByTestId('top-hud-bar');
    expect(hud).toHaveTextContent('Landing Approach');
    expect(hud).toHaveTextContent('Sol');
    expect(hud).toHaveTextContent('42');
    expect(screen.getByText('content')).toBeInTheDocument();
  });

  it('is one main landmark with the HUD title as the h1 and a focusable active-screen region', () => {
    render(
      <Screen hudTitle="Landing Approach" systemName="Sol">
        <p>content</p>
      </Screen>
    );
    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Landing Approach');
    const region = screen.getByRole('region', { name: 'Active screen' });
    expect(region).toHaveAttribute('tabindex', '0');
    expect(region).toContainElement(screen.getByText('content'));
  });

  it('falls back to the system name as the title and hides the HUD when asked', () => {
    const { rerender } = render(
      <Screen systemName="Sol">
        <p>content</p>
      </Screen>
    );
    expect(screen.getByTestId('top-hud-bar')).toHaveTextContent('Sol');
    rerender(
      <Screen showStatusBar={false}>
        <p>content</p>
      </Screen>
    );
    expect(screen.queryByTestId('top-hud-bar')).not.toBeInTheDocument();
  });

  it('keeps the drawer and slim menu under the deprecated showStatusBar={false} (hud-hidden)', () => {
    render(
      <Screen showStatusBar={false}>
        <p>content</p>
      </Screen>
    );
    expect(screen.queryByTestId('top-hud-bar')).not.toBeInTheDocument();
    expect(screen.getByTestId('app-shell')).toHaveAttribute('data-screen-chrome', 'hud-hidden');
    // Hud-hidden is not chromeless: the Help pill row and the drawer stay reachable.
    expect(screen.getByRole('button', { name: 'Help' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Game' })).toBeInTheDocument();
    expect(screen.getByTestId('bottom-drawer')).toBeInTheDocument();
    expect(screen.getByTestId('drawer-dock-spacer')).toBeInTheDocument();
  });

  it('resolves one chrome variant: an explicit chrome wins over showStatusBar', () => {
    const { rerender } = render(
      <Screen chrome="full" showStatusBar={false}>
        <p>content</p>
      </Screen>
    );
    expect(screen.getByTestId('top-hud-bar')).toBeInTheDocument();
    rerender(
      <Screen chrome="none" showStatusBar>
        <p>content</p>
      </Screen>
    );
    expect(screen.queryByTestId('top-hud-bar')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Help' })).not.toBeInTheDocument();
  });

  it('renders chromeless under chrome="none": no HUD, help pill, strip, dock, spacer or drawer', () => {
    render(
      <Screen
        chrome="none"
        drawerState="fullscreen"
        nextStrip={{ title: 'Tap Go', detail: 'to continue' }}
        actionDock={<ActionButton>Go</ActionButton>}
      >
        <p>content</p>
      </Screen>
    );
    const shell = screen.getByTestId('app-shell');
    expect(shell).toHaveAttribute('data-screen-chrome', 'none');
    expect(shell).toHaveClass('h-(--shell-height)');
    expect(screen.queryByTestId('top-hud-bar')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Help' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('hud-next-button')).not.toBeInTheDocument();
    expect(screen.queryByTestId('help-bar')).not.toBeInTheDocument();
    expect(screen.queryByTestId('screen-action-dock')).not.toBeInTheDocument();
    expect(screen.queryByTestId('drawer-dock-spacer')).not.toBeInTheDocument();
    expect(screen.queryByTestId('bottom-drawer')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Go' })).not.toBeInTheDocument();
    // The child alone fills the stage and is never inert: no drawer covers it.
    const main = screen.getByTestId('screen-main');
    expect(main).toContainElement(screen.getByText('content'));
    expect(main).not.toHaveAttribute('inert');
    expect(screen.getAllByRole('main')).toHaveLength(1);
  });

  it('hideDrawer keeps HUD and dock but renders no bottom tab drawer or spacer', () => {
    render(
      <Screen hideDrawer drawerState="fullscreen" actionDock={<ActionButton>Go</ActionButton>}>
        <p>content</p>
      </Screen>
    );
    expect(screen.getByTestId('top-hud-bar')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go' })).toBeInTheDocument();
    expect(screen.queryByTestId('bottom-drawer')).not.toBeInTheDocument();
    expect(screen.queryByTestId('drawer-dock-spacer')).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Game' })).not.toBeInTheDocument();
    // A leftover open-drawer state must not inert the stage.
    expect(screen.getByTestId('screen-main')).not.toHaveAttribute('inert');
  });

  it('restores the full chrome when chrome switches back from none to full', () => {
    const { rerender } = render(
      <Screen chrome="none" actionDock={<ActionButton>Go</ActionButton>}>
        <p>content</p>
      </Screen>
    );
    expect(screen.queryByTestId('bottom-drawer')).not.toBeInTheDocument();
    rerender(
      <Screen actionDock={<ActionButton>Go</ActionButton>}>
        <p>content</p>
      </Screen>
    );
    expect(screen.getByTestId('top-hud-bar')).toBeInTheDocument();
    expect(screen.getByTestId('bottom-drawer')).toBeInTheDocument();
    expect(screen.getByTestId('screen-action-dock')).toBeInTheDocument();
  });

  it('keeps a shell-owned StarBot draft across a chromeless round-trip (drawer unmounts)', async () => {
    const { rerender } = render(<ChatDraftScreen />);
    const input = screen.getByRole('textbox', { name: 'Message to StarBot' });
    await userEvent.type(input, 'status');
    expect(input).toHaveValue('status');

    rerender(<ChatDraftScreen chrome="none" />);
    expect(screen.queryByTestId('bottom-drawer')).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Message to StarBot' })).not.toBeInTheDocument();

    rerender(<ChatDraftScreen />);
    expect(screen.getByRole('textbox', { name: 'Message to StarBot' })).toHaveValue('status');
  });

  it('renders the action dock in the stage above the reserved tab-bar spacer, only when provided', () => {
    const { rerender } = render(
      <Screen actionDock={<ActionButton>Go</ActionButton>}>
        <p>content</p>
      </Screen>
    );
    const dock = screen.getByTestId('screen-action-dock');
    expect(dock).toContainElement(screen.getByRole('button', { name: 'Go' }));
    // The drawer is an overlay: the dock is followed by a spacer that reserves only the tab bar.
    expect(dock.nextElementSibling).toBe(screen.getByTestId('drawer-dock-spacer'));
    expect(screen.getByTestId('screen-stage')).toContainElement(
      screen.getByTestId('bottom-drawer')
    );
    rerender(
      <Screen>
        <p>content</p>
      </Screen>
    );
    expect(screen.queryByTestId('screen-action-dock')).not.toBeInTheDocument();
  });

  it('moves the Next? pill off the title row while in transit', () => {
    render(
      <Screen inTransit nextStrip={{ title: 'Tap Go', detail: 'to continue' }}>
        <p>content</p>
      </Screen>
    );
    const titleRow = screen.getByRole('heading', { level: 1 }).parentElement;
    const pill = screen.getByTestId('hud-next-button');
    expect(screen.getByTestId('top-hud-bar')).toContainElement(pill);
    expect(titleRow).not.toContainElement(pill);
  });

  it('puts the Next? pill in the HUD, only when a next step is given, and gives it no row', () => {
    const { rerender } = render(
      <Screen
        nextStrip={{ title: 'Tap Go', detail: 'to continue' }}
        actionDock={<ActionButton>Go</ActionButton>}
      >
        <p>content</p>
      </Screen>
    );
    const pill = screen.getByTestId('hud-next-button');
    expect(screen.getByTestId('top-hud-bar')).toContainElement(pill);
    expect(pill).toHaveAccessibleName('Next step: Tap Go');
    expect(screen.getByTestId('screen-main').nextElementSibling).toBe(
      screen.getByTestId('screen-action-dock')
    );
    expect(screen.getByTestId('screen-main')).toHaveClass('scrollbar-visible');
    rerender(
      <Screen actionDock={<ActionButton>Go</ActionButton>}>
        <p>content</p>
      </Screen>
    );
    expect(screen.queryByTestId('hud-next-button')).not.toBeInTheDocument();
  });

  it('keeps the screen mounted under a fullscreen drawer, but inert (overlay, not reflow)', () => {
    render(
      <Screen drawerState="fullscreen" actionDock={<ActionButton>Go</ActionButton>}>
        <p>content</p>
      </Screen>
    );
    expect(screen.getByText('content')).toBeInTheDocument();
    expect(screen.getByTestId('screen-main')).toHaveAttribute('inert');
    expect(screen.getByTestId('screen-action-dock')).toHaveAttribute('inert');
    expect(screen.getByTestId('bottom-drawer')).toBeInTheDocument();
  });

  it('leaves the screen interactive while the drawer is collapsed', () => {
    render(
      <Screen actionDock={<ActionButton>Go</ActionButton>}>
        <p>content</p>
      </Screen>
    );
    expect(screen.getByTestId('screen-main')).not.toHaveAttribute('inert');
    expect(screen.getByTestId('screen-action-dock')).not.toHaveAttribute('inert');
  });

  it('shows the screen guidance from Help while the drawer is collapsed', async () => {
    render(
      <Screen
        hudTitle="Spaceport Arrival"
        screenHelp={SCREEN_HELP_CONTENT['spaceport-welcome']}
        drawerState="collapsed"
        activeTab="cargo"
      >
        <p>content</p>
      </Screen>
    );
    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    const dialog = screen.getByRole('dialog', { name: 'Spaceport Arrival' });
    expect(within(dialog).getByText(/Recharge here while you plan trade/)).toBeInTheDocument();
  });

  const expandedSubTabCases: readonly DrawerTabId[] = [
    'cargo',
    'chat',
    'log',
    'financials',
    'game',
    'debug',
    'achievements',
    'next',
    'elements',
  ];

  it.each(expandedSubTabCases)(
    'overrides Help with the expanded %s sub-tab guidance',
    async (panel) => {
      render(
        <Screen
          hudTitle="Spaceport Arrival"
          screenHelp={SCREEN_HELP_CONTENT['spaceport-welcome']}
          drawerState="fullscreen"
          activeTab={panel}
          onDrawerStateChange={noop}
          onActiveTabChange={noop}
        >
          <p>content</p>
        </Screen>
      );
      await userEvent.click(screen.getByRole('button', { name: 'Help' }));
      const { title, summary } = TAB_HELP_CONTENT[panel];
      const dialog = screen.getByRole('dialog', { name: title });
      expect(within(dialog).getByText(summary)).toBeInTheDocument();
      expect(
        within(dialog).queryByText(/Recharge here while you plan trade/)
      ).not.toBeInTheDocument();
    }
  );

  it('switches the Help copy when the player moves between sub-tabs of one phone tab', async () => {
    const { rerender } = render(
      <Screen
        hudTitle="Spaceport Arrival"
        screenHelp={SCREEN_HELP_CONTENT['spaceport-welcome']}
        drawerState="fullscreen"
        activeTab="chat"
        onDrawerStateChange={noop}
        onActiveTabChange={noop}
      >
        <p>content</p>
      </Screen>
    );
    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    expect(screen.getByRole('dialog', { name: 'StarBot' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));
    rerender(
      <Screen
        hudTitle="Spaceport Arrival"
        screenHelp={SCREEN_HELP_CONTENT['spaceport-welcome']}
        drawerState="fullscreen"
        activeTab="log"
        onDrawerStateChange={noop}
        onActiveTabChange={noop}
      >
        <p>content</p>
      </Screen>
    );
    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    expect(screen.getByRole('dialog', { name: 'Log' })).toBeInTheDocument();
  });

  it('keeps the expanded drawer untouched when Help opens and closes', async () => {
    const onDrawerStateChange = vi.fn();
    const onActiveTabChange = vi.fn();
    render(
      <Screen
        hudTitle="Spaceport Arrival"
        screenHelp={SCREEN_HELP_CONTENT['spaceport-welcome']}
        drawerState="fullscreen"
        activeTab="cargo"
        onDrawerStateChange={onDrawerStateChange}
        onActiveTabChange={onActiveTabChange}
      >
        <p>content</p>
      </Screen>
    );
    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // Reopen and close via the dialog's OK action.
    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // The drawer never moved: still fullscreen on Hold, screen still covered.
    expect(onDrawerStateChange).not.toHaveBeenCalled();
    expect(onActiveTabChange).not.toHaveBeenCalled();
    expect(screen.getByTestId('bottom-drawer')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Hold' })).toHaveAttribute('data-state', 'active');
    expect(screen.getByTestId('screen-main')).toHaveAttribute('inert');
  });

  it('pressing a tab opens the drawer and hands the viewport to it', async () => {
    const onDrawerStateChange = vi.fn();
    render(
      <Screen onDrawerStateChange={onDrawerStateChange}>
        <p>content</p>
      </Screen>
    );
    await userEvent.click(screen.getByRole('tab', { name: 'Hold' }));
    expect(onDrawerStateChange).toHaveBeenCalledTimes(1);
    expect(onDrawerStateChange).toHaveBeenCalledWith('fullscreen');
    expect(screen.getByTestId('screen-main')).toHaveAttribute('inert');
  });
});

describe('Screen desktop deck (>=1280px)', () => {
  function stubWide(matches: boolean) {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({
        matches,
        addEventListener: () => {},
        removeEventListener: () => {},
      }))
    );
  }
  afterEach(() => vi.unstubAllGlobals());

  it('hides the HUD and the drawer spacer while the soft keyboard is up (phone widths)', () => {
    stubWide(false);
    document.documentElement.setAttribute('data-keyboard-open', 'true');
    try {
      render(
        <Screen>
          <p>content</p>
        </Screen>
      );
      expect(screen.queryByTestId('top-hud-bar')).not.toBeInTheDocument();
      expect(screen.queryByTestId('drawer-dock-spacer')).not.toBeInTheDocument();
      // Drawer chrome follows the same flag: open it and neither header nor tabs show.
      expect(screen.queryByTestId('bottom-drawer-header')).not.toBeInTheDocument();
    } finally {
      document.documentElement.removeAttribute('data-keyboard-open');
    }
  });

  it('keeps the mobile column and drawer below 1280px', () => {
    stubWide(false);
    render(
      <Screen>
        <p>content</p>
      </Screen>
    );
    expect(screen.getByTestId('bottom-drawer')).toBeInTheDocument();
    expect(screen.queryByTestId('desktop-deck')).not.toBeInTheDocument();
  });

  it('shows the stage, tab rail and Log/StarBot side pane without a drawer at >=1280px', () => {
    stubWide(true);
    render(
      <Screen actionDock={<ActionButton>Go</ActionButton>}>
        <p>content</p>
      </Screen>
    );
    expect(screen.getByTestId('desktop-deck')).toBeInTheDocument();
    expect(screen.queryByTestId('bottom-drawer')).not.toBeInTheDocument();
    expect(screen.getByTestId('deck-stage')).toContainElement(screen.getByTestId('stage-rail'));
    const side = screen.getByTestId('deck-side-pane');
    expect(within(side).getByRole('region', { name: 'Log' })).toBeInTheDocument();
    expect(within(side).getByRole('region', { name: 'StarBot' })).toBeInTheDocument();
    for (const name of ['Cargo', 'Financials', 'Game', 'Goals']) {
      expect(screen.getByRole('tab', { name })).toBeInTheDocument();
    }
    expect(screen.queryByRole('tab', { name: 'StarBot' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Log' })).not.toBeInTheDocument();
  });

  it('renders chromeless without the deck at >=1280px: no stage, side pane or HUD', () => {
    stubWide(true);
    render(
      <Screen
        chrome="none"
        nextStrip={{ title: 'Tap Go', detail: 'to continue' }}
        actionDock={<ActionButton>Go</ActionButton>}
      >
        <p>content</p>
      </Screen>
    );
    const shell = screen.getByTestId('app-shell');
    expect(shell).toHaveAttribute('data-screen-chrome', 'none');
    expect(shell).toHaveClass('h-(--shell-height)');
    // The deck is not mounted, so its density scope must not be applied either.
    expect(shell).not.toHaveAttribute('data-desktop-density');
    expect(screen.queryByTestId('desktop-deck')).not.toBeInTheDocument();
    expect(screen.queryByTestId('deck-stage')).not.toBeInTheDocument();
    expect(screen.queryByTestId('deck-side-pane')).not.toBeInTheDocument();
    expect(screen.queryByTestId('stage-rail')).not.toBeInTheDocument();
    expect(screen.queryByTestId('bottom-drawer')).not.toBeInTheDocument();
    expect(screen.queryByTestId('top-hud-bar')).not.toBeInTheDocument();
    expect(screen.queryByTestId('hud-next-button')).not.toBeInTheDocument();
    expect(screen.queryByTestId('screen-action-dock')).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Cargo' })).not.toBeInTheDocument();
    const main = screen.getByTestId('screen-main');
    expect(main).toContainElement(screen.getByText('content'));
    expect(main).not.toHaveAttribute('inert');
  });

  it('opens a rail tab as a sheet over the screen, reports it, and closes on a second press', async () => {
    stubWide(true);
    const onActiveTabChange = vi.fn();
    const onDrawerStateChange = vi.fn();
    render(
      <Screen onActiveTabChange={onActiveTabChange} onDrawerStateChange={onDrawerStateChange}>
        <p>content</p>
      </Screen>
    );
    expect(screen.queryByTestId('stage-rail-sheet')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Cargo' }));
    expect(onActiveTabChange).toHaveBeenCalledWith('cargo');
    expect(onDrawerStateChange).toHaveBeenLastCalledWith('expanded');
    expect(screen.getByTestId('stage-rail-sheet')).toBeInTheDocument();
    expect(screen.getByRole('separator', { name: 'Resize panel height' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Cargo' })).toHaveAttribute('data-state', 'active');
    await userEvent.click(screen.getByRole('tab', { name: 'Cargo' }));
    expect(onDrawerStateChange).toHaveBeenLastCalledWith('collapsed');
    expect(screen.queryByTestId('stage-rail-sheet')).not.toBeInTheDocument();
  });

  it('opens a fullscreen panel filling the stage, without the resize gripper', async () => {
    stubWide(true);
    const onDrawerStateChange = vi.fn();
    render(
      <Screen
        onDrawerStateChange={onDrawerStateChange}
        drawerState="fullscreen"
        activeTab="financials"
      >
        <p>content</p>
      </Screen>
    );
    expect(screen.getByTestId('stage-rail-sheet')).toHaveStyle({
      height: 'calc(var(--shell-height) - 8rem)',
    });
    expect(
      screen.queryByRole('separator', { name: 'Resize panel height' })
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Cargo' }));
    expect(onDrawerStateChange).toHaveBeenLastCalledWith('expanded');
    await userEvent.click(screen.getByRole('tab', { name: 'Financials' }));
    expect(onDrawerStateChange).toHaveBeenLastCalledWith('collapsed');
  });

  it('closes the sheet from the Close button and the Escape key', async () => {
    stubWide(true);
    render(
      <Screen>
        <p>content</p>
      </Screen>
    );
    await userEvent.click(screen.getByRole('tab', { name: 'Financials' }));
    await userEvent.click(screen.getByRole('button', { name: 'Close panel' }));
    expect(screen.queryByTestId('stage-rail-sheet')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Game' }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByTestId('stage-rail-sheet')).not.toBeInTheDocument();
  });

  it('opens the Goals sheet when the shell asks for Missions ▸ Next, which the rail has no tab for', () => {
    stubWide(true);
    render(
      <Screen drawerState="fullscreen" activeTab="next">
        <p>content</p>
      </Screen>
    );
    expect(screen.getByTestId('stage-rail-sheet')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Goals' })).toHaveAttribute('data-state', 'active');
  });

  it('keeps the sheet closed when the shell holds a side-pane tab as active', () => {
    stubWide(true);
    render(
      <Screen drawerState="fullscreen" activeTab="chat">
        <p>content</p>
      </Screen>
    );
    expect(screen.queryByTestId('stage-rail-sheet')).not.toBeInTheDocument();
  });

  it('shows the AutoPylot row under every chrome mode, minigame stages included', () => {
    const autopylot = {
      view: {
        badge: 'RUNNING' as const,
        tone: 'active' as const,
        scriptName: 'Starter Miner',
        progress: null,
        step: null,
        canPause: true,
        canResume: false,
      },
      onPause: noop,
      onResume: noop,
      onQuit: noop,
    };
    render(
      <Screen chrome="none" autopylot={autopylot}>
        <p>content</p>
      </Screen>
    );
    expect(screen.getByTestId('autopylot-hud-row')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pause AutoPylot' })).toBeInTheDocument();
  });

  it('shows no AutoPylot row without a run', () => {
    render(
      <Screen>
        <p>content</p>
      </Screen>
    );
    expect(screen.queryByTestId('autopylot-hud-row')).not.toBeInTheDocument();
  });
});
