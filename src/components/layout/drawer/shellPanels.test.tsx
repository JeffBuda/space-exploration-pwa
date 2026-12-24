import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { deliveryItem } from '@/test/deliveryItem';
import { FINANCIALS } from '@/test/financialsView';
import { makeLoanView } from '@/test/loanViews';
import { locatedTestBot } from '@/test/hackBotFixtures';
import { checkFreighterScript } from '@/lib/pybotFreighterCheck';
import { renderShellPanel } from './shellPanels';

const ctx = (keyboardOpen = false, showDeveloper = false) => ({
  onPanelChange: vi.fn(),
  onCollapse: vi.fn(),
  keyboardOpen,
  showDeveloper,
});
const ITEM = deliveryItem();

describe('renderShellPanel', () => {
  it('Hold shows the cargo and never the contracts', () => {
    render(renderShellPanel('cargo', { cargoHold: [], contracts: [ITEM] }, ctx()));
    expect(screen.getByText('Hold Empty')).toBeInTheDocument();
    expect(screen.queryByText(/Active Contracts/)).not.toBeInTheDocument();
  });

  it('Missions opens on Milestones, with Next and Elements beside it', () => {
    render(renderShellPanel('achievements', { contracts: [ITEM] }, ctx()));
    expect(screen.getByRole('radio', { name: 'Milestones' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Next' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Elements' })).toBeInTheDocument();
    expect(screen.getByText('Milestone Progress')).toBeInTheDocument();
    expect(screen.queryByText(/Active Contracts/)).not.toBeInTheDocument();
    expect(screen.queryByText('Discovery Codex')).not.toBeInTheDocument();
  });

  it('Missions Next shows the contracts in flight and the next goal', () => {
    render(renderShellPanel('next', { contracts: [ITEM] }, ctx()));
    expect(screen.getByRole('radio', { name: 'Next' })).toBeChecked();
    expect(screen.getByText('Active Contracts (1 / 4)')).toBeInTheDocument();
    expect(screen.queryByText('Discovery Codex')).not.toBeInTheDocument();
  });

  it('Missions Elements shows the Discovery Codex', () => {
    render(renderShellPanel('elements', {}, ctx()));
    expect(screen.getByRole('radio', { name: 'Elements' })).toBeChecked();
    expect(screen.getByRole('region', { name: 'Discovery Codex' })).toBeInTheDocument();
  });

  it('Missions reports a sub-tab the player picks', async () => {
    const context = ctx();
    render(renderShellPanel('achievements', {}, context));
    await userEvent.click(screen.getByRole('radio', { name: 'Elements' }));
    expect(context.onPanelChange).toHaveBeenCalledWith('elements');
  });

  it('Hold has one sub-tab, so no sub-tab row shows', () => {
    render(renderShellPanel('cargo', { cargoHold: [] }, ctx()));
    expect(screen.queryByRole('group', { name: 'Hold sections' })).not.toBeInTheDocument();
  });

  it('Comms toggles between StarBot and the Log and reports the choice', async () => {
    const context = ctx();
    render(renderShellPanel('chat', {}, context));
    expect(screen.getByRole('radio', { name: 'StarBot' })).toBeChecked();
    expect(screen.getByRole('log', { name: 'StarBot conversation' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Log' }));
    expect(context.onPanelChange).toHaveBeenCalledWith('log');
  });

  it('Comms offers Financials beside StarBot and the Log and shows the balance sheet', async () => {
    const context = ctx();
    render(renderShellPanel('financials', { financials: FINANCIALS }, context));
    expect(screen.getByRole('radio', { name: 'Financials' })).toBeChecked();
    expect(screen.getByTestId('financials-tab')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'StarBot' }));
    expect(context.onPanelChange).toHaveBeenCalledWith('chat');
  });

  it('Comms offers Loans after Financials and lists active loans', () => {
    const context = ctx();
    render(
      renderShellPanel(
        'loans',
        { loans: { loans: [makeLoanView()], onPayoffLoan: vi.fn() } },
        context
      )
    );
    expect(screen.getByRole('radio', { name: 'Loans' })).toBeChecked();
    expect(screen.getByRole('heading', { name: 'Bank loans' })).toBeInTheDocument();
    expect(screen.getByText(/Loan #1 · 400 CR over 72h at 10%/)).toBeInTheDocument();
  });

  it('the sub-tab row hides while the keyboard is up, on any phone tab', () => {
    render(renderShellPanel('achievements', {}, ctx(true)));
    expect(screen.queryByRole('radio', { name: 'Milestones' })).not.toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Elements' })).not.toBeInTheDocument();
  });

  it('Comms hides the channel toggle while the keyboard is up', () => {
    render(renderShellPanel('chat', {}, ctx(true)));
    expect(screen.queryByRole('radio', { name: 'StarBot' })).not.toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Log' })).not.toBeInTheDocument();
    expect(screen.getByRole('log', { name: 'StarBot conversation' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Message to StarBot' })).toBeInTheDocument();
  });

  it('Comms shows the Log when it is the current panel', () => {
    render(renderShellPanel('log', { logEntries: [] }, ctx()));
    expect(screen.getByRole('radio', { name: 'Log' })).toBeChecked();
    expect(screen.getByText('Log Empty')).toBeInTheDocument();
  });

  it('other panels render unchanged', async () => {
    render(renderShellPanel('game', {}, ctx()));
    // Game panel is lazy-loaded; wait for its chunk.
    expect(await screen.findByRole('heading', { name: 'Save data' })).toBeInTheDocument();
  });

  it('Game toggles between Game and Developer when the build offers Developer', async () => {
    const context = ctx(false, true);
    render(renderShellPanel('game', {}, context));
    expect(screen.getByRole('radio', { name: 'Game' })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: 'Developer' }));
    expect(context.onPanelChange).toHaveBeenCalledWith('debug');
  });

  it('the Developer panel renders without a toggle when the build does not offer it', () => {
    render(
      renderShellPanel(
        'debug',
        {
          debug: {
            getLogSnapshotSync: () => ({ entries: [], errors: [], initialSnapshot: null }),
            copyLogs: vi.fn(),
            copyError: vi.fn(),
          },
        },
        ctx()
      )
    );
    expect(screen.queryByRole('radio', { name: 'Developer' })).not.toBeInTheDocument();
  });

  it('Comms shows how many hacked bots are stopped on a fault beside Hacked Bots', () => {
    const fault = { line: 2, trace: 't', memorySnapshot: {}, capturedAtMs: 1 };
    const hackedBots = {
      bots: [
        locatedTestBot({ id: 'a', status: 'FAULT', lastFaultDump: fault }),
        locatedTestBot({ id: 'b', status: 'ACTIVE' }),
      ],
      placeLabel: (id: string) => id,
      checkScript: checkFreighterScript,
      onArmScript: vi.fn(),
      onCopyToNote: vi.fn(),
      onSetSettlement: vi.fn(),
      onPause: vi.fn(),
      onResume: vi.fn(),
    };
    render(renderShellPanel('hackedBots', { hackedBots }, ctx()));
    expect(screen.getByRole('radio', { name: 'Hacked Bots (1)' })).toBeChecked();
  });
});
