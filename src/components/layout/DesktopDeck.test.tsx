import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DesktopDeck } from './DesktopDeck';
import { SidePane } from './SidePane';
import { StageRail, type StageRailProps } from './StageRail';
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
    setStarbotHeight: vi.fn(),
    resetStarbotHeight: vi.fn(),
    reset: vi.fn(),
    ...over,
  };
}

const renderPanel = (tab: string) => <p>panel-{tab}</p>;

describe('DesktopDeck', () => {
  function renderDeck(desktop = makeDesktop()) {
    return render(
      <DesktopDeck
        desktop={desktop}
        nextStrip={{ title: 'Scan Cantor b', detail: 'New: Fe' }}
        actionDock={<ActionButton>Dock</ActionButton>}
        rail={<div data-testid="rail">rail</div>}
        side={<div data-testid="side">side</div>}
      >
        <p>active screen</p>
      </DesktopDeck>
    );
  }

  it('stacks screen, dock and rail in the stage, with the side pane beside it', () => {
    renderDeck();
    const stage = screen.getByTestId('deck-stage');
    expect(stage).toHaveTextContent('active screen');
    expect(stage).toContainElement(screen.getByTestId('screen-action-dock'));
    expect(stage).toContainElement(screen.getByTestId('rail'));
    expect(stage).not.toContainElement(screen.getByTestId('side'));
  });

  it('makes the active screen a keyboard-focusable named region, not a nested main', () => {
    renderDeck();
    const region = screen.getByRole('region', { name: 'Active screen' });
    expect(region).toHaveAttribute('tabindex', '0');
    expect(screen.queryByRole('main')).not.toBeInTheDocument();
  });

  it('omits the action dock when none is given', () => {
    render(
      <DesktopDeck desktop={makeDesktop()} rail={<div />} side={<div />}>
        <p>x</p>
      </DesktopDeck>
    );
    expect(screen.queryByTestId('screen-action-dock')).not.toBeInTheDocument();
  });

  it('sizes the stage from the persisted split percent and exposes it on the divider', () => {
    renderDeck(
      makeDesktop({ prefs: { ...DEFAULT_DESKTOP_PREFS, splitPercent: 64, density: 'compact' } })
    );
    expect(screen.getByTestId('deck-stage')).toHaveStyle({ flexBasis: '64%' });
    expect(screen.getByRole('separator')).toHaveAttribute('aria-valuenow', '64');
  });
});

describe('StageRail', () => {
  function renderRail(over: Partial<StageRailProps> = {}) {
    const props: StageRailProps = {
      tabs: ['achievements', 'cargo', 'financials'],
      activeTab: 'cargo',
      open: false,
      onTabPress: vi.fn(),
      onClose: vi.fn(),
      renderPanel,
      heightPx: 420,
      onHeightChange: vi.fn(),
      onHeightReset: vi.fn(),
      ...over,
    };
    render(<StageRail {...props} />);
    return props;
  }

  it('lists the tabs without a sheet while closed, none of them active', () => {
    renderRail();
    expect(screen.getAllByRole('tab')).toHaveLength(3);
    expect(screen.queryByTestId('stage-rail-sheet')).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Cargo' })).toHaveAttribute('data-state', 'inactive');
  });

  it('reports tab presses', async () => {
    const { onTabPress } = renderRail();
    await userEvent.click(screen.getByRole('tab', { name: 'Financials' }));
    expect(onTabPress).toHaveBeenCalledWith('financials');
  });

  it('opens the active panel as a sheet sized from heightPx, above a gripper', () => {
    renderRail({ open: true, heightPx: 333 });
    const sheet = screen.getByTestId('stage-rail-sheet');
    expect(sheet).toHaveStyle({ height: '333px' });
    expect(sheet).toHaveAccessibleName('Cargo panel');
    expect(screen.getByText('panel-cargo')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Cargo' })).toHaveAttribute('data-state', 'active');
    expect(sheet.firstElementChild).toBe(screen.getByTestId('drawer-gripper'));
  });

  it('closes from the Close button and the Escape key', async () => {
    const { onClose } = renderRail({ open: true });
    await userEvent.click(screen.getByRole('button', { name: 'Close panel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(screen.getByTestId('stage-rail-sheet'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(screen.getByTestId('stage-rail-sheet'), { key: 'a' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('counts the hacked bots stopped on a fault on the Hacked Bots tab only', () => {
    renderRail({ tabs: ['cargo', 'hackedBots'], botFaults: 2 });
    const badge = screen.getByTestId('bot-fault-badge');
    expect(badge).toHaveTextContent('2');
    expect(badge).toHaveAccessibleName('2 bot faults');
    expect(screen.getByRole('tab', { name: 'Hacked Bots' })).toContainElement(badge);
    expect(screen.getByRole('tab', { name: 'Cargo' })).not.toContainElement(badge);
  });

  it('shows no fault badge when no bot is stopped, and singular wording for one', () => {
    renderRail({ tabs: ['cargo', 'hackedBots'] });
    expect(screen.queryByTestId('bot-fault-badge')).not.toBeInTheDocument();
  });

  it('words a single fault in the singular', () => {
    renderRail({ tabs: ['cargo', 'hackedBots'], botFaults: 1 });
    expect(screen.getByTestId('bot-fault-badge')).toHaveAccessibleName('1 bot fault');
  });

  it('forwards gripper changes and reset to the shell', () => {
    const { onHeightChange, onHeightReset } = renderRail({ open: true, heightPx: 280 });
    const gripper = screen.getByTestId('drawer-gripper');
    fireEvent.keyDown(gripper, { key: 'ArrowUp' });
    expect(onHeightChange).toHaveBeenCalledWith(304);
    fireEvent.doubleClick(gripper);
    expect(onHeightReset).toHaveBeenCalled();
  });
});

describe('SidePane', () => {
  it('shows the Log above StarBot, both always mounted', () => {
    render(<SidePane renderPanel={renderPanel} desktop={makeDesktop()} />);
    const log = screen.getByRole('region', { name: 'Log' });
    const bot = screen.getByRole('region', { name: 'StarBot' });
    expect(log).toHaveTextContent('panel-log');
    expect(bot).toHaveTextContent('panel-chat');
    expect(log.compareDocumentPosition(bot) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(bot).toHaveStyle({ height: `${DEFAULT_DESKTOP_PREFS.starbotHeightPx}px` });
  });

  it('resizes StarBot from the gripper between the two', () => {
    const desktop = makeDesktop();
    render(<SidePane renderPanel={renderPanel} desktop={desktop} />);
    const gripper = screen.getByRole('separator', { name: 'Resize StarBot height' });
    fireEvent.keyDown(gripper, { key: 'ArrowUp' });
    expect(desktop.setStarbotHeight).toHaveBeenCalledWith(
      DEFAULT_DESKTOP_PREFS.starbotHeightPx + 24
    );
    fireEvent.doubleClick(gripper);
    expect(desktop.resetStarbotHeight).toHaveBeenCalled();
  });

  it('routes settings changes to the preferences API', async () => {
    const desktop = makeDesktop();
    render(<SidePane renderPanel={renderPanel} desktop={desktop} />);
    await userEvent.click(screen.getByTestId('desktop-settings-toggle'));
    await userEvent.click(screen.getByRole('radio', { name: 'Dense' }));
    expect(desktop.setDensity).toHaveBeenCalledWith('dense');
    await userEvent.click(screen.getByRole('button', { name: 'Reset to default' }));
    expect(desktop.reset).toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByTestId('desktop-settings-body')).not.toBeInTheDocument();
  });
});
