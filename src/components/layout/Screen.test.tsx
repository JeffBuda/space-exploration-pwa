import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Screen } from './Screen';
import { ActionButton } from '@/components/elements/ActionButton';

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

  it('marks the viewport shell so document geometry audits can measure it', () => {
    render(
      <Screen systemName="Sol" credits={1} energy={1}>
        <p>content</p>
      </Screen>
    );
    expect(screen.getByTestId('app-shell')).toBe(screen.getByRole('main'));
    expect(screen.getByTestId('app-shell')).toHaveClass('h-dvh', 'overflow-hidden');
  });

  it('marks the three shell regions: top/bottom chrome and the designated main scroller (BT-11)', () => {
    render(
      <Screen drawerState="fullscreen" actionDock={<ActionButton>Go</ActionButton>}>
        <p>content</p>
      </Screen>
    );
    expect(screen.getByTestId('top-hud-bar')).toHaveAttribute('data-app-chrome', 'top');
    expect(screen.getByTestId('bottom-drawer')).toHaveAttribute('data-app-chrome', 'bottom');
    const main = screen.getByTestId('screen-main');
    expect(main).toHaveAttribute('data-ux-scroll-region', 'main');
    expect(main).toHaveClass('min-h-0', 'min-w-0', 'overflow-y-auto', 'overscroll-contain');
    expect(screen.getByTestId('screen-stage')).toHaveClass('min-h-0', 'min-w-0', 'flex-1');
    const panel = document.querySelector('[data-ux-scroll-region="drawer-panel"]');
    expect(panel).not.toBeNull();
    expect(panel).toHaveClass('min-h-0', 'overflow-y-auto', 'overscroll-contain');
  });

  it('marks the slim menu row as top chrome when the HUD is hidden (BT-11)', () => {
    const { container } = render(
      <Screen showStatusBar={false}>
        <p>content</p>
      </Screen>
    );
    expect(screen.queryByTestId('top-hud-bar')).not.toBeInTheDocument();
    expect(container.querySelector('[data-app-chrome="top"]')).not.toBeNull();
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

  it('renders the help bar immediately above the action dock, only when a next step is given', () => {
    const { rerender } = render(
      <Screen
        nextStrip={{ title: 'Tap Go', detail: 'to continue' }}
        actionDock={<ActionButton>Go</ActionButton>}
      >
        <p>content</p>
      </Screen>
    );
    const help = screen.getByTestId('objective-strip');
    expect(help).toHaveTextContent('Tap Go');
    expect(help.nextElementSibling).toBe(screen.getByTestId('screen-action-dock'));
    expect(screen.getByTestId('screen-main').nextElementSibling).toBe(help);
    expect(screen.getByTestId('screen-main')).toHaveClass('scrollbar-visible');
    rerender(
      <Screen actionDock={<ActionButton>Go</ActionButton>}>
        <p>content</p>
      </Screen>
    );
    expect(screen.queryByTestId('objective-strip')).not.toBeInTheDocument();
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

  it('pressing a tab opens the drawer and hands the viewport to it', async () => {
    const onDrawerStateChange = vi.fn();
    render(
      <Screen onDrawerStateChange={onDrawerStateChange}>
        <p>content</p>
      </Screen>
    );
    await userEvent.click(screen.getByRole('tab', { name: 'Map' }));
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

  it('shows the map pane, screen and docked console without a drawer at >=1280px', () => {
    stubWide(true);
    render(
      <Screen actionDock={<ActionButton>Go</ActionButton>}>
        <p>content</p>
      </Screen>
    );
    expect(screen.getByTestId('desktop-deck')).toBeInTheDocument();
    expect(screen.queryByTestId('bottom-drawer')).not.toBeInTheDocument();
    expect(screen.getByTestId('deck-map-pane')).toBeInTheDocument();
    expect(screen.getByTestId('docked-console')).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Nav' })).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Cargo' })).toBeInTheDocument();
  });

  it('switches console tabs and reports them to the shell', async () => {
    stubWide(true);
    const onActiveTabChange = vi.fn();
    render(
      <Screen onActiveTabChange={onActiveTabChange}>
        <p>content</p>
      </Screen>
    );
    await userEvent.click(screen.getByRole('tab', { name: 'StarBot' }));
    expect(onActiveTabChange).toHaveBeenCalledWith('chat');
    expect(screen.getByRole('tab', { name: 'StarBot' })).toHaveAttribute('data-state', 'active');
  });
});
