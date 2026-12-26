import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { reduceLogged } from '@/game/gameReducer';
import { GameLogViewer } from './GameLogViewer';
import { logRowsOf, type LogTransition } from './logRows';

const tickAt = (ms: number): string => `T+${String(ms)}`;

const transition = (type: string, payload: Record<string, unknown>, ms: number): LogTransition => ({
  timestampMs: ms,
  fromPhase: 'SPACEPORT_WELCOME',
  toPhase: 'SPACEPORT_WELCOME',
  stateDiff: {},
  action: { type, payload },
});

const TRANSITIONS: readonly LogTransition[] = [
  transition('ENTER_MARKET', {}, 1_000),
  transition('EXECUTE_TRADE', { direction: 'BUY', symbol: 'Fe', price: 10, quantity: 3 }, 2_000),
  transition('TOGGLE_SYSTEM_MENU', {}, 3_000),
];

describe('GameLogViewer', () => {
  it('words each transition as a Comms Log row and drops tap noise', () => {
    render(<GameLogViewer transitions={TRANSITIONS} formatTimestamp={tickAt} />);
    const rows = screen.getAllByTestId('log-entry');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText('T+2000')).toBeInTheDocument();
    expect(within(rows[0]).getByText(/Bought 3/)).toBeInTheDocument();
  });

  it('narrows the rows with the type filter', async () => {
    render(<GameLogViewer transitions={TRANSITIONS} formatTimestamp={tickAt} />);
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Filter by type' }),
      'mining'
    );
    expect(screen.getByText('No entries of this type')).toBeInTheDocument();
  });

  it('says the log is empty before anything happened', () => {
    render(<GameLogViewer transitions={[]} formatTimestamp={tickAt} />);
    expect(screen.getByText('Log Empty')).toBeInTheDocument();
  });

  it('hands the visible lines to the caller when Copy is pressed', async () => {
    const onCopy = vi.fn();
    render(<GameLogViewer transitions={TRANSITIONS} formatTimestamp={tickAt} onCopy={onCopy} />);
    await userEvent.click(screen.getByRole('button', { name: 'Copy' }));
    expect(onCopy).toHaveBeenCalledOnce();
    expect(onCopy.mock.calls[0]?.[0]).toContain('[Trade] Bought 3');
  });

  it('offers no Copy button unless the caller can copy', () => {
    render(<GameLogViewer transitions={TRANSITIONS} formatTimestamp={tickAt} />);
    expect(screen.queryByRole('button', { name: 'Copy' })).not.toBeInTheDocument();
  });

  it('disables Copy while nothing is visible', () => {
    render(<GameLogViewer transitions={[]} formatTimestamp={tickAt} onCopy={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Copy' })).toBeDisabled();
  });

  it('can fill a flex parent and hide its heading', () => {
    render(
      <GameLogViewer transitions={TRANSITIONS} formatTimestamp={tickAt} fill heading={null} />
    );
    expect(screen.queryByText('Log')).not.toBeInTheDocument();
    expect(screen.getByTestId('scrollable-list').className).toContain('max-h-none');
  });

  it('shows rows for entries produced by the real engine reducer', () => {
    const start = createInitialGameState('log-viewer');
    const { entry } = reduceLogged(start, { type: 'ENTER_MARKET' }, () => 5_000);
    expect(entry).not.toBeNull();
    render(<GameLogViewer transitions={entry ? [entry] : []} formatTimestamp={tickAt} />);
    expect(screen.getByText(/market/i)).toBeInTheDocument();
  });
});

describe('GameLogViewer extra filters', () => {
  const extra = [
    {
      value: 'pythonvm',
      label: 'PythonVM',
      content: <p>trace body</p>,
      copyText: 'trace copy text',
    },
  ];
  const pick = (value: string) =>
    userEvent.selectOptions(screen.getByRole('combobox', { name: 'Filter by type' }), value);

  it('adds the filter after the game types', () => {
    render(
      <GameLogViewer transitions={TRANSITIONS} formatTimestamp={tickAt} extraFilters={extra} />
    );
    const labels = within(screen.getByRole('combobox', { name: 'Filter by type' }))
      .getAllByRole('option')
      .map((option) => option.textContent);
    expect(labels.at(-1)).toBe('PythonVM');
    expect(labels[0]).toBe('All types');
  });

  it('swaps the game rows for the filter content, and back again', async () => {
    render(
      <GameLogViewer transitions={TRANSITIONS} formatTimestamp={tickAt} extraFilters={extra} />
    );
    await pick('pythonvm');
    expect(screen.getByText('trace body')).toBeInTheDocument();
    expect(screen.queryByTestId('log-entry')).not.toBeInTheDocument();
    await pick('all');
    expect(screen.queryByText('trace body')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('log-entry')).toHaveLength(2);
  });

  it('hands the chosen filter its own text on Copy', async () => {
    const onCopy = vi.fn();
    render(
      <GameLogViewer
        transitions={TRANSITIONS}
        formatTimestamp={tickAt}
        onCopy={onCopy}
        extraFilters={extra}
      />
    );
    await pick('pythonvm');
    await userEvent.click(screen.getByRole('button', { name: 'Copy' }));
    expect(onCopy).toHaveBeenCalledWith('trace copy text');
  });

  it('keeps Copy disabled while the filter has no text', async () => {
    render(
      <GameLogViewer
        transitions={TRANSITIONS}
        formatTimestamp={tickAt}
        onCopy={vi.fn()}
        extraFilters={[{ ...extra[0], copyText: '' }]}
      />
    );
    await pick('pythonvm');
    expect(screen.getByRole('button', { name: 'Copy' })).toBeDisabled();
  });
});

describe('logRowsOf', () => {
  it('skips an entry that cannot be worded instead of throwing', () => {
    const broken = {
      ...transition('EXECUTE_TRADE', {}, 1),
      stateDiff: null,
    } as unknown as LogTransition;
    expect(() =>
      logRowsOf([broken, ...TRANSITIONS], { system: String, body: String, lane: String })
    ).not.toThrow();
  });
});
