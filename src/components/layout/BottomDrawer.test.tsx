import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RouteSummary } from '@/engine/mapTypes';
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

  it('keeps seven tabs, with StarBot in place of Codex', () => {
    render(<BottomDrawer tabs={[...ALL_TABS]} />);
    const names = within(screen.getByTestId('bottom-drawer'))
      .getAllByRole('tab')
      .map((tab) => tab.getAttribute('aria-label'));
    expect(names).toEqual(['Nav', 'Cargo', 'StarBot', 'Log', 'Game', 'Goals', 'Debug']);
    expect(names).not.toContain('Codex');
  });

  it('every tab trigger is at least 44px topped and 44px wide from 360px up', () => {
    // Below 360px seven 44px floors plus gaps overflow the row, so triggers share it equally (min-w-0); the 44px floor returns at 360px.
    render(<BottomDrawer tabs={[...ALL_TABS]} />);
    for (const tab of screen.getAllByRole('tab')) {
      expect(tab).toHaveClass('min-h-[44px]', 'min-w-0', 'min-[360px]:min-w-[44px]');
    }
  });

  it('opens the StarBot panel with the chat input and history feed', async () => {
    render(<BottomDrawer tabs={[...ALL_TABS]} />);
    await userEvent.click(screen.getByRole('tab', { name: 'StarBot' }));
    expect(screen.getByRole('log', { name: 'StarBot conversation' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Message to StarBot' })).toBeInTheDocument();
  });

  it('styles the scrollbar of the Goals panel and of the Periodic Table inside it', async () => {
    render(<BottomDrawer tabs={[...ALL_TABS]} drawerData={{ discoveredElementIds: [1, 6] }} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Goals' }));
    const panel = screen.getByRole('tabpanel');
    expect(panel).toHaveClass('scrollbar-visible', 'overflow-y-auto');
    expect(panel.querySelector('[class*="max-h-[280px]"]')).toHaveClass('scrollbar-visible');
  });

  it('renders the Periodic Table inside the Goals panel', async () => {
    render(<BottomDrawer tabs={[...ALL_TABS]} drawerData={{ discoveredElementIds: [1, 6] }} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Goals' }));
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
    await userEvent.click(screen.getByRole('tab', { name: 'Nav' }));
    expect(drawerState()).toBe('fullscreen');
    expect(screen.getByTestId('bottom-drawer').className).toContain('h-full');

    await userEvent.click(screen.getByRole('tab', { name: 'Cargo' }));
    expect(drawerState()).toBe('fullscreen');
    expect(screen.getByTestId('bottom-drawer').className).toContain('h-full');

    await userEvent.click(screen.getByRole('tab', { name: 'Cargo' }));
    expect(drawerState()).toBe('collapsed');
  });

  it('keeps the tab bar below the panel so the tabs never move while the drawer opens', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('tab', { name: 'Cargo' }));
    const tablist = screen.getByRole('tablist');
    const panel = screen.getByRole('tabpanel');
    expect(panel.compareDocumentPosition(tablist) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('an open drawer is visibly emphasised: primary edge + glow, grabber, accented header', async () => {
    render(<Harness />);
    const drawer = screen.getByTestId('bottom-drawer');
    expect(drawer.className).not.toContain('border-primary');
    await userEvent.click(screen.getByRole('tab', { name: 'Nav' }));
    expect(drawerState()).toBe('fullscreen');
    expect(drawer.className).toContain('border-primary');
    expect(drawer.className).toContain('shadow-');
    expect(screen.getByTestId('bottom-drawer-grabber')).toBeInTheDocument();
    const header = screen.getByTestId('bottom-drawer-header');
    expect(header.className).toContain('bg-primary/10');
    expect(within(header).getByText('Nav')).toBeInTheDocument();
  });

  it('the close button is large (48px) and outlined in the primary colour', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('tab', { name: 'Nav' }));
    const close = screen.getByRole('button', { name: 'Collapse drawer' });
    expect(close.className).toContain('h-12');
    expect(close.className).toContain('w-12');
    expect(close.className).toContain('border-primary');
  });

  it('the close button, the scrim, and a downward swipe on the header all collapse it', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('tab', { name: 'Cargo' }));
    await userEvent.click(screen.getByRole('button', { name: 'Collapse drawer' }));
    expect(drawerState()).toBe('collapsed');

    await userEvent.click(screen.getByRole('tab', { name: 'Cargo' }));
    await userEvent.click(screen.getByTestId('bottom-drawer-scrim'));
    expect(drawerState()).toBe('collapsed');

    await userEvent.click(screen.getByRole('tab', { name: 'Cargo' }));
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
    await userEvent.click(screen.getByRole('tab', { name: 'Nav' }));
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
    await userEvent.click(screen.getByRole('tab', { name: 'Cargo' }));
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

  it('Engage warp in the Nav tab engages warp and closes the drawer', async () => {
    const onGo = vi.fn();
    render(<Harness onGo={onGo} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Nav' }));
    expect(drawerState()).toBe('fullscreen');
    await userEvent.click(screen.getByRole('button', { name: 'Engage warp' }));
    expect(onGo).toHaveBeenCalledTimes(1);
    expect(drawerState()).toBe('collapsed');
  });

  it('works uncontrolled too', async () => {
    render(<BottomDrawer tabs={['cargo']} defaultTab="cargo" />);
    await userEvent.click(screen.getByRole('tab', { name: 'Cargo' }));
    expect(screen.getByRole('tabpanel')).toBeInTheDocument();
  });
});
