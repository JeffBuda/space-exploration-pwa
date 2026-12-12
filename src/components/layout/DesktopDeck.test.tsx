import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DesktopDeck } from './DesktopDeck';
import { DockedConsoleTabs } from './DockedConsoleTabs';
import { DEFAULT_DESKTOP_PREFS } from '@/lib/desktopPrefs';
import type { DesktopPrefsApi } from '@/hooks/useDesktopPrefs';
import { ActionButton } from '@/components/elements/ActionButton';

function makeDesktop(over: Partial<DesktopPrefsApi> = {}): DesktopPrefsApi {
  return {
    prefs: DEFAULT_DESKTOP_PREFS,
    setSplitPercent: vi.fn(),
    setDensity: vi.fn(),
    setDrawerHeight: vi.fn(),
    resetDrawerHeight: vi.fn(),
    reset: vi.fn(),
    ...over,
  };
}

function renderDeck() {
  return render(
    <DesktopDeck
      desktop={makeDesktop()}
      mapPane={<div data-testid="map">map</div>}
      nextStrip={{ title: 'Scan Cantor b', detail: 'New: Fe' }}
      actionDock={<ActionButton>Dock</ActionButton>}
      console={<div data-testid="console">console</div>}
    >
      <p>active screen</p>
    </DesktopDeck>
  );
}

describe('DesktopDeck', () => {
  it('shows map, screen, dock and console side by side', () => {
    renderDeck();
    expect(screen.getByTestId('deck-map-pane')).toContainElement(screen.getByTestId('map'));
    const pane = screen.getByTestId('deck-command-pane');
    expect(pane).toHaveTextContent('active screen');
    expect(pane).toContainElement(screen.getByTestId('screen-action-dock'));
    expect(pane).toContainElement(screen.getByTestId('console'));
  });

  it('makes the active screen a keyboard-focusable named region, not a nested main', () => {
    renderDeck();
    const region = screen.getByRole('region', { name: 'Active screen' });
    expect(region).toHaveAttribute('tabindex', '0');
    expect(screen.queryByRole('main')).not.toBeInTheDocument();
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });

  it('omits the action dock when none is given', () => {
    render(
      <DesktopDeck desktop={makeDesktop()} mapPane={<div />} console={<div />}>
        <p>x</p>
      </DesktopDeck>
    );
    expect(screen.queryByTestId('screen-action-dock')).not.toBeInTheDocument();
  });

  it('toggles the map to full width and back without remounting it', async () => {
    renderDeck();
    const map = screen.getByTestId('map');
    const toggle = screen.getByTestId('map-fullscreen-toggle');
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(toggle);
    expect(screen.getByTestId('deck-map-pane')).toHaveClass('col-span-12');
    expect(screen.queryByTestId('deck-command-pane')).not.toBeInTheDocument();
    expect(screen.getByTestId('map')).toBe(map);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(toggle);
    expect(screen.getByTestId('deck-command-pane')).toBeInTheDocument();
    expect(screen.getByTestId('map')).toBe(map);
  });
});

describe('DockedConsoleTabs', () => {
  const renderPanel = (tab: string) => <p>panel-{tab}</p>;
  const HEIGHT = { heightPx: 280, onHeightChange: vi.fn(), onHeightReset: vi.fn() };

  it('shows the active tab panel and reports tab presses', async () => {
    const onTabChange = vi.fn();
    render(
      <DockedConsoleTabs
        tabs={['cargo', 'chat']}
        activeTab="chat"
        onTabChange={onTabChange}
        renderPanel={renderPanel}
        {...HEIGHT}
      />
    );
    expect(screen.getByText('panel-chat')).toBeInTheDocument();
    expect(screen.queryByText('panel-cargo')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Cargo' }));
    expect(onTabChange).toHaveBeenCalledWith('cargo');
  });

  it('falls back to the first tab when the shared active tab is the map', () => {
    render(
      <DockedConsoleTabs
        tabs={['cargo', 'chat']}
        activeTab="nav"
        onTabChange={vi.fn()}
        renderPanel={renderPanel}
        {...HEIGHT}
        unreadLogAlerts={2}
      />
    );
    expect(screen.getByText('panel-cargo')).toBeInTheDocument();
  });

  it('puts the gripper above a compact tab strip and sizes the console from heightPx', () => {
    render(
      <DockedConsoleTabs
        tabs={['cargo', 'chat']}
        activeTab="cargo"
        onTabChange={vi.fn()}
        renderPanel={renderPanel}
        {...HEIGHT}
        heightPx={333}
      />
    );
    const consoleEl = screen.getByTestId('docked-console');
    expect(consoleEl).toHaveStyle({ height: '333px' });
    const gripper = screen.getByTestId('drawer-gripper');
    const tablist = screen.getByRole('tablist');
    expect(consoleEl.firstElementChild).toBe(gripper);
    expect(gripper.nextElementSibling).toBe(tablist);
    expect(tablist).toHaveClass('h-8');
    expect(screen.getByRole('tab', { name: 'Cargo' })).toHaveClass('h-7');
  });

  it('styles the scrollbar of the docked console panel', () => {
    render(
      <DockedConsoleTabs
        tabs={['cargo', 'chat']}
        activeTab="cargo"
        onTabChange={vi.fn()}
        renderPanel={renderPanel}
        {...HEIGHT}
      />
    );
    expect(screen.getByRole('tabpanel')).toHaveClass('scrollbar-visible', 'overflow-y-auto');
  });

  it('forwards gripper changes and reset to the shell', () => {
    const onHeightChange = vi.fn();
    const onHeightReset = vi.fn();
    render(
      <DockedConsoleTabs
        tabs={['cargo']}
        activeTab="cargo"
        onTabChange={vi.fn()}
        renderPanel={renderPanel}
        heightPx={280}
        onHeightChange={onHeightChange}
        onHeightReset={onHeightReset}
      />
    );
    const gripper = screen.getByTestId('drawer-gripper');
    fireEvent.keyDown(gripper, { key: 'ArrowUp' });
    expect(onHeightChange).toHaveBeenCalledWith(304);
    fireEvent.doubleClick(gripper);
    expect(onHeightReset).toHaveBeenCalled();
  });

  it('badges unread alerts on the log tab', () => {
    render(
      <DockedConsoleTabs
        tabs={['cargo', 'log']}
        activeTab="cargo"
        onTabChange={vi.fn()}
        renderPanel={renderPanel}
        {...HEIGHT}
        unreadLogAlerts={3}
      />
    );
    expect(screen.getByTestId('log-unread-badge')).toHaveTextContent('3');
  });
});

describe('DesktopDeck split + settings', () => {
  it('sizes the map pane from the persisted split percent and exposes it on the divider', () => {
    render(
      <DesktopDeck
        desktop={makeDesktop({
          prefs: { splitPercent: 64, density: 'compact', drawerHeightPx: 280 },
        })}
        mapPane={<div />}
        console={<div />}
      >
        <p>x</p>
      </DesktopDeck>
    );
    expect(screen.getByTestId('deck-map-pane')).toHaveStyle({ flexBasis: '64%' });
    expect(screen.getByRole('separator')).toHaveAttribute('aria-valuenow', '64');
  });

  it('hides the divider in full-screen map mode', async () => {
    renderDeck();
    await userEvent.click(screen.getByTestId('map-fullscreen-toggle'));
    expect(screen.queryByRole('separator')).not.toBeInTheDocument();
  });

  it('routes settings changes to the preferences API', async () => {
    const desktop = makeDesktop();
    render(
      <DesktopDeck desktop={desktop} mapPane={<div />} console={<div />}>
        <p>x</p>
      </DesktopDeck>
    );
    await userEvent.click(screen.getByTestId('desktop-settings-toggle'));
    await userEvent.click(screen.getByRole('radio', { name: 'Dense' }));
    expect(desktop.setDensity).toHaveBeenCalledWith('dense');
    await userEvent.click(screen.getByRole('button', { name: 'Reset to default' }));
    expect(desktop.reset).toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByTestId('desktop-settings-body')).not.toBeInTheDocument();
  });
});
