import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RouteSummary } from '@/engine/mapTypes';
import { deliveryItem } from '@/test/deliveryItem';
import { BottomDrawer, type DrawerState } from './BottomDrawer';

const ROUTE: RouteSummary = {
  legs: [
    {
      legIndex: 0,
      fromNodeId: 'sol',
      toNodeId: 'alpha',
      toNodeName: 'Alpha',
      distanceLY: 4,
      energyCost: 10,
      durationSeconds: 60,
    },
  ],
  totalDistanceLY: 4,
  totalEnergyCost: 10,
  totalDurationSeconds: 60,
  canAfford: true,
  energyShortfall: 0,
};

function Harness({ onGo = vi.fn() }: { onGo?: () => void }) {
  const [state, setState] = useState<DrawerState>('collapsed');
  return (
    <>
      <output data-testid="state">{state}</output>
      <BottomDrawer
        tabs={['nav', 'cargo']}
        drawerState={state}
        onDrawerStateChange={setState}
        drawerData={{ summary: ROUTE, activeRoute: ['alpha'], onEngageWarp: onGo }}
      />
    </>
  );
}

const drawerState = () => screen.getByTestId('state').textContent;

/** jsdom's PointerEvent drops clientY; a MouseEvent with a pointer* type carries it to React. */
const pointer = (el: Element, type: 'pointerdown' | 'pointerup', clientY: number) =>
  fireEvent(el, new MouseEvent(type, { bubbles: true, clientY }));

describe('BottomDrawer tab set', () => {
  const ALL_TABS = ['nav', 'cargo', 'chat', 'log', 'game', 'achievements', 'debug'] as const;

  it('shows five phone tabs: Map, Hold, Missions, Comms, Game', () => {
    render(<BottomDrawer tabs={[...ALL_TABS]} />);
    const names = within(screen.getByTestId('bottom-drawer'))
      .getAllByRole('tab')
      .map((tab) => tab.getAttribute('aria-label'));
    expect(names).toEqual(['Map', 'Hold', 'Missions', 'Comms', 'Game']);
  });

  it('opens the Game tab with the save tools', async () => {
    render(<BottomDrawer tabs={[...ALL_TABS]} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Game' }));
    expect(await screen.findByRole('heading', { name: 'Save data' })).toBeInTheDocument();
    expect(screen.getByText('Export Save')).toBeInTheDocument();
  });

  it('every tab trigger is at least 44x44', () => {
    render(<BottomDrawer tabs={[...ALL_TABS]} />);
    for (const tab of screen.getAllByRole('tab')) {
      expect(tab).toHaveClass('min-h-[44px]', 'min-w-[44px]');
    }
  });

  it('opens the StarBot panel with the chat input and history feed', async () => {
    render(<BottomDrawer tabs={[...ALL_TABS]} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Comms' }));
    expect(screen.getByRole('log', { name: 'StarBot conversation' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Message to StarBot' })).toBeInTheDocument();
  });

  it('styles the scrollbar of the Goals panel and of the Periodic Table inside it', async () => {
    render(<BottomDrawer tabs={[...ALL_TABS]} drawerData={{ discoveredElementIds: [1, 6] }} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Missions' }));
    const panel = screen.getByRole('tabpanel');
    expect(panel).toHaveClass('scrollbar-visible', 'overflow-y-auto');
    expect(within(panel).getByTestId('codex-table')).toHaveClass('scrollbar-visible');
  });

  it('renders the Periodic Table inside the Goals panel', async () => {
    render(<BottomDrawer tabs={[...ALL_TABS]} drawerData={{ discoveredElementIds: [1, 6] }} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Missions' }));
    expect(screen.getByText('2 / 118')).toBeInTheDocument();
  });
});

describe('BottomDrawer overlay', () => {
  it('collapsed: only the tab bar is rendered — no handle bar, header or panel', () => {
    render(<Harness />);
    const drawer = screen.getByTestId('bottom-drawer');
    expect(within(drawer).getAllByRole('tab')).toHaveLength(2);
    expect(screen.queryByTestId('bottom-drawer-header')).not.toBeInTheDocument();
    expect(screen.queryByRole('tabpanel')).not.toBeInTheDocument();
    // No decorative grab handle (the grey pill that used to sit at the left).
    expect(drawer.querySelector('.bg-muted.rounded-full')).toBeNull();
  });

  it('is an absolutely positioned overlay layer above the screen, with a pass-through shell', () => {
    render(<Harness />);
    const layer = screen.getByTestId('bottom-drawer-layer');
    expect(layer.className).toContain('absolute');
    expect(layer.className).toContain('z-30');
    expect(layer.className).toContain('pointer-events-none');
    expect(screen.getByTestId('bottom-drawer').className).toContain('absolute');
  });

  it('every tab opens fullscreen; pressing the active tab again collapses', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('tab', { name: 'Map' }));
    expect(drawerState()).toBe('fullscreen');
    expect(screen.getByTestId('bottom-drawer').className).toContain('h-full');

    await userEvent.click(screen.getByRole('tab', { name: 'Hold' }));
    expect(drawerState()).toBe('fullscreen');
    expect(screen.getByTestId('bottom-drawer').className).toContain('h-full');

    await userEvent.click(screen.getByRole('tab', { name: 'Hold' }));
    expect(drawerState()).toBe('collapsed');
  });

  it('keeps the tab bar below the panel so the tabs never move while the drawer opens', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('tab', { name: 'Hold' }));
    const tablist = screen.getByRole('tablist');
    const panel = screen.getByRole('tabpanel');
    expect(panel.compareDocumentPosition(tablist) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('an open drawer is visibly emphasised: primary edge + glow, grabber, accented header', async () => {
    render(<Harness />);
    const drawer = screen.getByTestId('bottom-drawer');
    expect(drawer.className).not.toContain('border-primary');
    await userEvent.click(screen.getByRole('tab', { name: 'Map' }));
    expect(drawerState()).toBe('fullscreen');
    expect(drawer.className).toContain('border-primary');
    expect(drawer.className).toContain('shadow-');
    expect(screen.getByTestId('bottom-drawer-grabber')).toBeInTheDocument();
    const header = screen.getByTestId('bottom-drawer-header');
    expect(header.className).toContain('bg-primary/10');
    expect(within(header).getByText('Map')).toBeInTheDocument();
  });

  it('the close button is large (48px) and outlined in the primary colour', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('tab', { name: 'Map' }));
    const close = screen.getByRole('button', { name: 'Collapse drawer' });
    expect(close.className).toContain('h-12');
    expect(close.className).toContain('w-12');
    expect(close.className).toContain('border-primary');
  });

  it('the close button, the scrim, and a downward swipe on the header all collapse it', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('tab', { name: 'Hold' }));
    await userEvent.click(screen.getByRole('button', { name: 'Collapse drawer' }));
    expect(drawerState()).toBe('collapsed');

    await userEvent.click(screen.getByRole('tab', { name: 'Hold' }));
    await userEvent.click(screen.getByTestId('bottom-drawer-scrim'));
    expect(drawerState()).toBe('collapsed');

    await userEvent.click(screen.getByRole('tab', { name: 'Hold' }));
    const header = screen.getByTestId('bottom-drawer-header');
    pointer(header, 'pointerdown', 100);
    pointer(header, 'pointerup', 110); // too short: stays open
    expect(drawerState()).toBe('fullscreen');
    pointer(header, 'pointerdown', 100);
    pointer(header, 'pointerup', 220);
    expect(drawerState()).toBe('collapsed');
  });

  it('Nav opens full with a down chevron left of X; toggling flips half/full; X closes', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('tab', { name: 'Map' }));
    const toggle = screen.getByTestId('drawer-height-toggle');
    const close = screen.getByRole('button', { name: 'Collapse drawer' });
    expect(toggle).toHaveAccessibleName('Collapse drawer to half height');
    expect(toggle).toHaveAttribute('data-drawer-height', 'full');
    expect(toggle.nextElementSibling).toBe(close);
    for (const b of [toggle, close]) {
      expect(b.className).toContain('min-h-[44px]');
      expect(b.className).toContain('min-w-[44px]');
    }
    await userEvent.click(toggle);
    expect(drawerState()).toBe('expanded');
    expect(toggle).toHaveAccessibleName('Expand drawer to full height');
    expect(toggle).toHaveAttribute('data-drawer-height', 'half');
    await userEvent.click(toggle);
    expect(drawerState()).toBe('fullscreen');
    await userEvent.click(close);
    expect(drawerState()).toBe('collapsed');
  });

  it('Cargo opens full with a down chevron; toggling flips to half and back; X closes', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('tab', { name: 'Hold' }));
    const toggle = screen.getByTestId('drawer-height-toggle');
    expect(toggle).toHaveAttribute('data-drawer-height', 'full');
    expect(toggle).toHaveAccessibleName('Collapse drawer to half height');
    await userEvent.click(toggle);
    expect(drawerState()).toBe('expanded');
    expect(toggle).toHaveAccessibleName('Expand drawer to full height');
    await userEvent.click(toggle);
    expect(drawerState()).toBe('fullscreen');
    await userEvent.click(screen.getByRole('button', { name: 'Collapse drawer' }));
    expect(drawerState()).toBe('collapsed');
  });

  it('Begin Transit in the Map tab engages warp and closes the drawer', async () => {
    const onGo = vi.fn();
    render(<Harness onGo={onGo} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Map' }));
    expect(drawerState()).toBe('fullscreen');
    await userEvent.click(screen.getByRole('button', { name: 'Begin Transit' }));
    expect(onGo).toHaveBeenCalledTimes(1);
    expect(drawerState()).toBe('collapsed');
  });

  it('keyboard open: no header, no tab bar, panel fills the sheet to the keyboard edge', () => {
    render(
      <BottomDrawer
        tabs={['nav', 'cargo', 'chat', 'log', 'achievements']}
        defaultTab="chat"
        defaultState="fullscreen"
        keyboardOpen
      />
    );
    expect(screen.queryByTestId('bottom-drawer-header')).not.toBeInTheDocument();
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Collapse drawer' })).not.toBeInTheDocument();
    const drawer = screen.getByTestId('bottom-drawer');
    expect(drawer.className).toContain('h-full');
    expect(drawer.className).toContain('pb-0');
    expect(drawer.className).not.toContain('pb-(--sab)');
    // The open panel is still there, now with the chrome's height.
    expect(screen.getByRole('log', { name: 'StarBot conversation' })).toBeInTheDocument();
  });

  it('keyboard open from half height still fills the sheet height', () => {
    render(<BottomDrawer tabs={['nav', 'cargo']} defaultState="expanded" keyboardOpen />);
    expect(screen.getByTestId('bottom-drawer').className).toContain('h-full');
  });

  it('works uncontrolled too', async () => {
    render(<BottomDrawer tabs={['cargo']} defaultTab="cargo" />);
    await userEvent.click(screen.getByRole('tab', { name: 'Hold' }));
    expect(screen.getByRole('tabpanel')).toBeInTheDocument();
  });
});

describe('BottomDrawer phone tabs', () => {
  const READY = deliveryItem({ atDestination: true });
  const BLOCKED = deliveryItem({ atDestination: true, blockReason: 'No cargo' });

  it('has no active tab while collapsed, and pressing the active tab again collapses', async () => {
    render(<Harness />);
    for (const tab of screen.getAllByRole('tab')) {
      expect(tab).toHaveAttribute('data-state', 'inactive');
    }
    await userEvent.click(screen.getByRole('tab', { name: 'Map' }));
    expect(drawerState()).toBe('fullscreen');
    expect(screen.getByRole('tab', { name: 'Map' })).toHaveAttribute('data-state', 'active');
    await userEvent.click(screen.getByRole('tab', { name: 'Map' }));
    expect(drawerState()).toBe('collapsed');
  });

  it('badges Missions with deliveries ready to complete and Comms with unread alerts', () => {
    render(
      <BottomDrawer
        tabs={['nav', 'cargo', 'chat', 'log', 'achievements']}
        drawerData={{ contracts: [READY, BLOCKED], unreadLogAlerts: 3 }}
      />
    );
    expect(screen.getByTestId('missions-badge')).toHaveTextContent('1');
    expect(screen.getByTestId('comms-badge')).toHaveTextContent('3');
    expect(screen.getByLabelText('1 ready')).toBeInTheDocument();
    expect(screen.getByLabelText('3 unread alerts')).toBeInTheDocument();
  });

  it('shows no badge when nothing is ready or unread', () => {
    render(
      <BottomDrawer tabs={['nav', 'achievements', 'chat']} drawerData={{ contracts: [BLOCKED] }} />
    );
    expect(screen.queryByTestId('missions-badge')).not.toBeInTheDocument();
    expect(screen.queryByTestId('comms-badge')).not.toBeInTheDocument();
  });

  it('only offers tabs whose panels the shell provides', () => {
    render(<BottomDrawer tabs={['nav']} />);
    const names = screen.getAllByRole('tab').map((tab) => tab.getAttribute('aria-label'));
    expect(names).toEqual(['Map']);
  });
});
