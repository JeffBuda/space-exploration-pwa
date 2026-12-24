import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { LocatedHackBot } from '@/engine/hackBot.types';
import { locatedTestBot } from '@/test/hackBotFixtures';
import { HackedBotsTab } from './HackedBotsTab';
import { expectNoNpcWord } from '@/test/noNpcCopy';

function bot(overrides: Partial<LocatedHackBot>): LocatedHackBot {
  return locatedTestBot(overrides);
}

const PLACES: Readonly<Record<string, string>> = {
  'sol-earth-port': 'Sol Earth Port',
  'alpha-ring-port': 'a port you have not mapped',
};

function renderTab(bots: readonly LocatedHackBot[]) {
  const handlers = {
    onOpenEditor: vi.fn(),
    onCopySourceToNote: vi.fn(),
    onSetSettlement: vi.fn(),
    onPause: vi.fn(),
    onResume: vi.fn(),
  };
  render(<HackedBotsTab bots={bots} placeLabel={(id) => PLACES[id] ?? id} {...handlers} />);
  return handlers;
}

const FAULT = {
  line: 7,
  trace: 'NameError: x is not defined',
  memorySnapshot: {},
  capturedAtMs: 1,
};

describe('HackedBotsTab list', () => {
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

  it('renders no NPC wording in visible text', () => {
    renderTab([
      bot({ id: 'a', status: 'FAULT', lastFaultDump: FAULT }),
      bot({ id: 'b', hijacked: false }),
    ]);
    expectNoNpcWord(document.body.textContent);
  });
});

describe('HackedBotsTab status', () => {
  it('shows the status pill, and the script line only when a script line caused the fault', () => {
    renderTab([
      bot({ id: 'a', name: 'Active Bot', status: 'ACTIVE' }),
      bot({ id: 'b', name: 'Idle Bot', status: 'IDLE' }),
      bot({ id: 'c', name: 'Broken Bot', status: 'FAULT', lastFaultDump: FAULT }),
      bot({ id: 'd', name: 'Refused Bot', status: 'FAULT', lastFaultDump: { ...FAULT, line: 0 } }),
    ]);
    expect(screen.getByText('ACTIVE')).toBeInTheDocument();
    expect(screen.getByText('IDLE')).toBeInTheDocument();
    expect(screen.getAllByText('FAULT')).toHaveLength(2);
    expect(screen.getAllByText(/^Line \d+$/)).toHaveLength(1);
    expect(screen.getByText('Line 7')).toBeInTheDocument();
  });

  it('says why a faulted bot stopped', () => {
    renderTab([bot({ status: 'FAULT', lastFaultDump: FAULT })]);
    expect(screen.getByTestId('bot-fault-trace')).toHaveTextContent('NameError: x is not defined');
  });

  it('says where the bot is, what it carries and what it earned, naming only mapped ports', () => {
    renderTab([
      bot({
        id: 'a',
        nodeId: 'sol-earth-port',
        cargo: { symbol: 'Fe', qty: 5, costCredits: 50 },
        earnedCredits: 125,
      }),
      bot({
        id: 'b',
        nodeId: 'sol-earth-port',
        leg: { toNodeId: 'alpha-ring-port', arriveAtSeconds: 9 },
      }),
    ]);
    expect(screen.getByText('Docked at Sol Earth Port')).toBeInTheDocument();
    expect(screen.getByText('5 Fe aboard')).toBeInTheDocument();
    expect(screen.getByText('125 CR earned')).toBeInTheDocument();
    expect(screen.getByText('Flying to a port you have not mapped')).toBeInTheDocument();
    expect(screen.getByText('Empty hold')).toBeInTheDocument();
    expect(screen.getByText('0 CR earned')).toBeInTheDocument();
  });
});

describe('HackedBotsTab actions', () => {
  it('opens the editor for any hacked bot wherever it is', async () => {
    const { onOpenEditor } = renderTab([bot({ id: 'far', locationNodeId: 'alpha-ring-port' })]);
    await userEvent.click(screen.getByRole('button', { name: 'Open Editor' }));
    expect(onOpenEditor).toHaveBeenCalledWith('far');
  });

  it('invokes onCopySourceToNote with the bot id', async () => {
    const { onCopySourceToNote } = renderTab([bot({ id: 'a' })]);
    await userEvent.click(screen.getByRole('button', { name: 'Copy Source to Note' }));
    expect(onCopySourceToNote).toHaveBeenCalledWith('a');
  });

  it('offers Pause to a running bot, Resume to a paused one, and neither to a faulted one', async () => {
    const { onPause, onResume } = renderTab([bot({ id: 'run', name: 'Runner', status: 'ACTIVE' })]);
    await userEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(onPause).toHaveBeenCalledWith('run');
    expect(screen.queryByRole('button', { name: 'Resume' })).not.toBeInTheDocument();
    expect(onResume).not.toHaveBeenCalled();
  });

  it('resumes a paused bot, and a faulted bot can do neither', async () => {
    const { onResume } = renderTab([bot({ id: 'idle', status: 'IDLE' })]);
    await userEvent.click(screen.getByRole('button', { name: 'Resume' }));
    expect(onResume).toHaveBeenCalledWith('idle');
  });

  it('offers neither Pause nor Resume to a faulted bot', () => {
    renderTab([bot({ status: 'FAULT', lastFaultDump: FAULT })]);
    expect(screen.queryByRole('button', { name: 'Pause' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Resume' })).not.toBeInTheDocument();
  });
});

describe('HackedBotsTab settlement', () => {
  it('shows the bot’s settlement as the chosen option', () => {
    renderTab([bot({ settlement: 'skim' })]);
    const group = screen.getByRole('radiogroup', { name: 'Settlement for Freighter Bot' });
    expect(within(group).getByRole('radio', { name: 'Skim profit' })).toBeChecked();
    expect(within(group).getByRole('radio', { name: 'My account' })).not.toBeChecked();
  });

  it('changes the settlement to the option pressed', async () => {
    const { onSetSettlement } = renderTab([bot({ id: 'a', settlement: 'skim' })]);
    await userEvent.click(screen.getByRole('radio', { name: 'My account' }));
    expect(onSetSettlement).toHaveBeenCalledWith('a', 'player');
  });
});
