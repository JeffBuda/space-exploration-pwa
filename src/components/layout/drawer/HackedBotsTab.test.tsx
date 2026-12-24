import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createSeededHackBot } from '@/engine/hackBotTemplates';
import type { LocatedHackBot } from '@/engine/hackBot.types';
import { HackedBotsTab } from './HackedBotsTab';

function bot(overrides: Partial<LocatedHackBot>): LocatedHackBot {
  return {
    ...createSeededHackBot({
      id: 'bot-1',
      name: 'Freighter Bot',
      archetype: 'arbitrage',
      route: ['sol-earth-port', 'alpha-ring-port'],
      phaseSeconds: 0,
      homePortId: 'sol-earth-port',
      awayPortId: 'alpha-ring-port',
      symbol: 'ORE',
      dummyAccountLabel: 'ACCT-ABC-904',
      batchQty: 5,
    }),
    hijacked: true,
    locationNodeId: 'sol-earth-port',
    ...overrides,
  };
}

function renderTab(
  bots: readonly LocatedHackBot[],
  playerNodeId: string | null = 'sol-earth-port'
) {
  const handlers = { onOpenEditor: vi.fn(), onCopySourceToNote: vi.fn() };
  render(<HackedBotsTab bots={bots} playerNodeId={playerNodeId} {...handlers} />);
  return handlers;
}

describe('HackedBotsTab', () => {
  it('shows a friendly empty state when no bot is hacked', () => {
    renderTab([bot({ id: 'a', hijacked: false })]);
    expect(screen.getByText(/No Hacked Bots yet/)).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Hacked Bots' })).not.toBeInTheDocument();
  });

  it('excludes bots that are not hacked', () => {
    renderTab([
      bot({ id: 'a', name: 'Taken Bot', hijacked: true }),
      bot({ id: 'b', name: 'Free Bot', hijacked: false }),
    ]);
    const list = screen.getByRole('list', { name: 'Hacked Bots' });
    expect(within(list).getByText('Taken Bot')).toBeInTheDocument();
    expect(within(list).queryByText('Free Bot')).not.toBeInTheDocument();
  });

  it('shows the status pill and the fault line for a faulted bot', () => {
    renderTab([
      bot({ id: 'a', name: 'Active Bot', status: 'ACTIVE' }),
      bot({ id: 'b', name: 'Idle Bot', status: 'IDLE' }),
      bot({
        id: 'c',
        name: 'Broken Bot',
        status: 'FAULT',
        lastFaultDump: { line: 7, trace: 't', memorySnapshot: {}, capturedAtMs: 1 },
      }),
    ]);
    expect(screen.getByText('ACTIVE')).toBeInTheDocument();
    expect(screen.getByText('IDLE')).toBeInTheDocument();
    expect(screen.getByText('FAULT')).toBeInTheDocument();
    expect(screen.getByText('Line 7')).toBeInTheDocument();
  });

  it('shows a bot on a lane as in transit and never offers its editor', () => {
    renderTab([bot({ locationNodeId: null })], null);
    expect(screen.getByText('In transit')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'At another node' })).toBeDisabled();
  });

  it('enables Open Editor only for a co-located bot', async () => {
    const { onOpenEditor } = renderTab(
      [
        bot({ id: 'here', name: 'Near Bot', locationNodeId: 'sol-earth-port' }),
        bot({ id: 'away', name: 'Far Bot', locationNodeId: 'alpha-ring-port' }),
      ],
      'sol-earth-port'
    );
    expect(screen.getByRole('button', { name: 'Open Editor' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'At another node' })).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: 'Open Editor' }));
    expect(onOpenEditor).toHaveBeenCalledWith('here');
  });

  it('invokes onCopySourceToNote with the bot id', async () => {
    const { onCopySourceToNote } = renderTab([bot({ id: 'a' })]);
    await userEvent.click(screen.getByRole('button', { name: 'Copy Source to Note' }));
    expect(onCopySourceToNote).toHaveBeenCalledWith('a');
  });

  it('renders no NPC wording in visible text', () => {
    renderTab([bot({ id: 'a' }), bot({ id: 'b', hijacked: false })]);
    expect(document.body.textContent).not.toMatch(/\bnpc\b/i);
  });
});
