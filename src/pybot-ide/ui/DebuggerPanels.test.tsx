import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { DebugFrame } from '@/pybot/vm/debugTypes';
import { pythonIdeExtensions } from '../editor/pythonExtensions';
import { createIdeChatSession, sendIdeChat } from '../sim/ideChat';
import type { IdeLogEntry } from '../sim/ideLogs';
import { createSeedGameState, DEFAULT_SEED } from '../sim/session';
import { CallStackPanel } from './CallStackPanel';
import { ChatBotPanel } from './ChatBotPanel';
import { IdeLogPanel } from './IdeLogPanel';
import { LocalsPanel } from './LocalsPanel';
import { MemoryPanel } from './MemoryPanel';

const SAMPLE_FRAMES: readonly DebugFrame[] = [
  {
    name: 'main',
    line: 14,
    col: 9,
    locals: [{ name: 'x', typeName: 'int', repr: '7' }],
  },
  {
    name: 'double',
    line: 6,
    col: 5,
    locals: [
      { name: 'doubled', typeName: 'int', repr: '14' },
      { name: 'items', typeName: 'list', repr: "[1, 'two', [3, 4]]" },
      { name: 'empty_dict', typeName: 'dict', repr: '{}' },
    ],
  },
];

describe('PyBotIDE Visual Studio-style debugger panels', () => {
  it('LocalsPanel renders variables and expands list/dict previews', () => {
    const { rerender } = render(<LocalsPanel frame={null} />);
    expect(screen.getByRole('region', { name: 'Locals' })).toHaveTextContent(/breakpoint/i);

    rerender(<LocalsPanel frame={SAMPLE_FRAMES[1] ?? null} />);
    expect(screen.getByText('doubled')).toBeInTheDocument();
    expect(screen.getByText('14')).toBeInTheDocument();

    const expandList = screen.getByRole('button', { name: 'Inspect items' });
    expect(expandList).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(expandList);
    expect(expandList).toHaveAttribute('aria-expanded', 'true');
    const itemsList = screen.getByRole('list', { name: 'items items' });
    expect(itemsList).toHaveTextContent('[0] 1');
    expect(itemsList).toHaveTextContent("[1] 'two'");
    expect(itemsList).toHaveTextContent('[2] [3, 4]');

    fireEvent.click(screen.getByRole('button', { name: 'Inspect empty_dict' }));
    expect(screen.getByRole('list', { name: 'empty_dict items' })).toHaveTextContent('(empty)');
  });

  it('CallStackPanel lists frames top-down, marks selected frame, and dispatches frame clicks', () => {
    const onSelect = vi.fn();
    render(
      <CallStackPanel
        frames={SAMPLE_FRAMES}
        selectedIndex={1}
        scriptName="Scout"
        onSelectFrame={onSelect}
      />
    );
    const region = screen.getByRole('region', { name: 'Call Stack' });
    const buttons = within(region).getAllByRole('button');
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toHaveTextContent('#0 double — Scout:L6:5');
    expect(buttons[0]).toHaveAttribute('aria-current', 'true');
    expect(buttons[1]).toHaveTextContent('#1 main — Scout:L14:9');

    fireEvent.click(buttons[1]);
    expect(onSelect).toHaveBeenCalledWith(0);
  });

  it('MemoryPanel shows UTF-8 byte meter, key sizes, badges, and JSON view', () => {
    render(
      <MemoryPanel memory={{ alpha: 123, label: 'ok' }} isTrialPreview={false} isDebugPaused />
    );
    const region = screen.getByRole('region', { name: 'Memory' });
    expect(within(region).getByText('Paused')).toBeInTheDocument();
    expect(within(region).getByText(/\/ 65536 B/)).toBeInTheDocument();
    expect(within(region).getByRole('list', { name: 'Memory keys' })).toHaveTextContent('alpha:');
    expect(within(region).getByLabelText('Memory JSON')).toHaveTextContent('"label": "ok"');
  });

  it('ChatBotPanel renders transcript, pending Confirm/Cancel controls, and sends on Enter', () => {
    const state = createSeedGameState(DEFAULT_SEED);
    const market = sendIdeChat(createIdeChatSession(), 'market', state);
    const proposed = sendIdeChat(market.chat, 'buy 1 recon probe', market.gameState);
    const onSend = vi.fn();
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    render(
      <ChatBotPanel
        chat={proposed.chat}
        draft="status"
        gamePhase={market.gameState.gamePhase}
        onDraftChange={vi.fn()}
        onSend={onSend}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );
    const input = screen.getByRole('textbox', { name: 'StarBot command' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSend).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('IdeLogPanel filters entries by category and triggers clear', () => {
    const entries: readonly IdeLogEntry[] = [
      { id: '1', category: 'probe', timestamp: 'T+1s', message: 'probe ping' },
      { id: '2', category: 'pythonvm', timestamp: 'T+2s', message: 'VM telemetry' },
      { id: '3', category: 'fault', timestamp: 'T+3s', message: 'ZeroDivisionError' },
    ];
    const onFilter = vi.fn();
    const onClear = vi.fn();

    const { rerender } = render(
      <IdeLogPanel entries={entries} filter="all" onFilterChange={onFilter} onClear={onClear} />
    );
    const log = screen.getByRole('log', { name: 'Log entries' });
    expect(log).toHaveTextContent('probe ping');
    expect(log).toHaveTextContent('VM telemetry');
    expect(log).toHaveTextContent('ZeroDivisionError');

    fireEvent.change(screen.getByLabelText('Log category filter'), {
      target: { value: 'pythonvm' },
    });
    expect(onFilter).toHaveBeenCalledWith('pythonvm');

    rerender(
      <IdeLogPanel entries={entries} filter="fault" onFilterChange={onFilter} onClear={onClear} />
    );
    expect(log).toHaveTextContent('ZeroDivisionError');
    expect(log).not.toHaveTextContent('probe ping');

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('CodeMirror activeLine option highlights the target line with .cm-debug-active-line', () => {
    const parent = document.createElement('div');
    document.body.append(parent);
    const view = new EditorView({
      parent,
      state: EditorState.create({
        doc: 'def main():\n    x = 1\n    return None\n',
        extensions: pythonIdeExtensions(() => undefined, { activeLine: 2 }),
      }),
    });
    const highlighted = view.dom.querySelector('.cm-debug-active-line');
    expect(highlighted).not.toBeNull();
    expect(highlighted?.getAttribute('data-debug-active-line')).toBe('2');
    view.destroy();
  });
});
