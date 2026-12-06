import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DesktopDeck } from './DesktopDeck';
import { DockedConsoleTabs } from './DockedConsoleTabs';

function renderDeck() {
  return render(
    <DesktopDeck
      mapPane={<div data-testid="map">map</div>}
      helpText="help"
      actionDock={<button type="button">Dock</button>}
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

  it('omits the action dock when none is given', () => {
    render(
      <DesktopDeck mapPane={<div />} console={<div />}>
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

  it('shows the active tab panel and reports tab presses', async () => {
    const onTabChange = vi.fn();
    render(
      <DockedConsoleTabs
        tabs={['cargo', 'codex']}
        activeTab="codex"
        onTabChange={onTabChange}
        renderPanel={renderPanel}
      />
    );
    expect(screen.getByText('panel-codex')).toBeInTheDocument();
    expect(screen.queryByText('panel-cargo')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Cargo' }));
    expect(onTabChange).toHaveBeenCalledWith('cargo');
  });

  it('falls back to the first tab when the shared active tab is the map', () => {
    render(
      <DockedConsoleTabs
        tabs={['cargo', 'codex']}
        activeTab="nav"
        onTabChange={vi.fn()}
        renderPanel={renderPanel}
        unreadLogAlerts={2}
      />
    );
    expect(screen.getByText('panel-cargo')).toBeInTheDocument();
  });

  it('badges unread alerts on the log tab', () => {
    render(
      <DockedConsoleTabs
        tabs={['cargo', 'log']}
        activeTab="cargo"
        onTabChange={vi.fn()}
        renderPanel={renderPanel}
        unreadLogAlerts={3}
      />
    );
    expect(screen.getByTestId('log-unread-badge')).toHaveTextContent('3');
  });
});
