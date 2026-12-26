import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { NoteDoc } from '@/lib/notesStore';
import { copyTextSyncSafe } from '@/lib/logStorage';
import { NotesTab } from './NotesTab';

vi.mock('@/lib/logStorage', () => ({ copyTextSyncSafe: vi.fn() }));

const NOTE: NoteDoc = {
  id: 'note-1',
  title: 'Route scan',
  body: 'Unrevealed ids: sys-7',
  createdAtMs: 100,
  updatedAtMs: 100,
};

const FAULT_NOTE: NoteDoc = {
  id: 'note-2',
  title: 'Crash dump',
  body: 'line 4',
  createdAtMs: 200,
  updatedAtMs: 250,
  hasFaultDump: true,
};

function renderTab(notes: readonly NoteDoc[]) {
  const handlers = {
    onCreateNote: vi.fn(),
    onUpdateNote: vi.fn(),
    onDeleteNote: vi.fn(),
  };
  render(<NotesTab notes={notes} {...handlers} />);
  return handlers;
}

describe('NotesTab list', () => {
  it('renders a friendly empty state with New Note', () => {
    renderTab([]);
    expect(screen.getByText(/No notes yet/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New Note' })).toBeInTheDocument();
  });

  it('invokes onCreateNote when New Note is tapped', async () => {
    const { onCreateNote } = renderTab([]);
    await userEvent.click(screen.getByRole('button', { name: 'New Note' }));
    expect(onCreateNote).toHaveBeenCalledTimes(1);
  });

  it('lists every note and badges fault dumps and updated notes', () => {
    renderTab([NOTE, FAULT_NOTE]);
    const list = screen.getByRole('list', { name: 'Notes' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByRole('button', { name: /Crash dump/ })).toHaveTextContent('FAULT DUMP');
    expect(screen.getByRole('button', { name: /Crash dump/ })).toHaveTextContent('Updated');
    expect(screen.getByRole('button', { name: /Route scan/ })).not.toHaveTextContent('FAULT DUMP');
  });
});

describe('NotesTab detail', () => {
  it('opens the detail view for a selected note', async () => {
    renderTab([NOTE]);
    await userEvent.click(screen.getByRole('button', { name: /Route scan/ }));
    expect(screen.getByRole('textbox', { name: 'Note title' })).toHaveValue('Route scan');
    expect(screen.getByRole('textbox', { name: 'Note body' })).toHaveValue('Unrevealed ids: sys-7');
  });

  it('sends each title edit to onUpdateNote', async () => {
    const { onUpdateNote } = renderTab([NOTE]);
    await userEvent.click(screen.getByRole('button', { name: /Route scan/ }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Note title' }), '!');
    expect(onUpdateNote).toHaveBeenLastCalledWith('note-1', { title: 'Route scan!' });
  });

  it('sends body edits to onUpdateNote', async () => {
    const { onUpdateNote } = renderTab([NOTE]);
    await userEvent.click(screen.getByRole('button', { name: /Route scan/ }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Note body' }), '2');
    expect(onUpdateNote).toHaveBeenLastCalledWith('note-1', { body: 'Unrevealed ids: sys-72' });
  });

  it('invokes onDeleteNote and returns to the list when Delete is tapped', async () => {
    const { onDeleteNote } = renderTab([NOTE]);
    await userEvent.click(screen.getByRole('button', { name: /Route scan/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onDeleteNote).toHaveBeenCalledWith('note-1');
    expect(screen.getByTestId('notes-tab')).toBeInTheDocument();
  });

  it('returns to the list with Back to Notes', async () => {
    renderTab([NOTE]);
    await userEvent.click(screen.getByRole('button', { name: /Route scan/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Back to Notes' }));
    expect(screen.getByRole('list', { name: 'Notes' })).toBeInTheDocument();
  });

  it('warns about a very large body without truncating the text', async () => {
    const big = 'z'.repeat(16_001);
    renderTab([{ ...NOTE, body: big }]);
    await userEvent.click(screen.getByRole('button', { name: /Route scan/ }));
    expect(screen.getByText(/This note is very large/)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Note body' })).toHaveValue(big);
  });

  it('copies the note body from the tap itself with Copy note', async () => {
    renderTab([NOTE]);
    await userEvent.click(screen.getByRole('button', { name: /Route scan/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Copy note' }));
    expect(copyTextSyncSafe).toHaveBeenLastCalledWith('Unrevealed ids: sys-7');
    expect(screen.getByRole('button', { name: 'Copied!' })).toBeInTheDocument();
  });

  it('copies the very large body in full', async () => {
    const big = 'z'.repeat(16_001);
    renderTab([{ ...NOTE, body: big }]);
    await userEvent.click(screen.getByRole('button', { name: /Route scan/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Copy note' }));
    expect(copyTextSyncSafe).toHaveBeenLastCalledWith(big);
  });

  it('has nothing to copy in an empty note', async () => {
    renderTab([{ ...NOTE, body: '' }]);
    await userEvent.click(screen.getByRole('button', { name: /Route scan/ }));
    expect(screen.getByRole('button', { name: 'Copy note' })).toBeDisabled();
  });

  it('fills the panel height and lets the body stretch, so it fits above the soft keyboard', async () => {
    renderTab([NOTE]);
    await userEvent.click(screen.getByRole('button', { name: /Route scan/ }));
    expect(screen.getByTestId('note-detail')).toHaveClass('flex', 'h-full', 'flex-col');
    expect(screen.getByRole('textbox', { name: 'Note body' })).toHaveClass('flex-1', 'resize-none');
  });

  it('shows no large-body warning for a normal note', async () => {
    renderTab([NOTE]);
    await userEvent.click(screen.getByRole('button', { name: /Route scan/ }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
