import { useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { InputControls } from '@/components/elements/InputControlsNamespace';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { Label } from '@/components/ui/label';
import { isLargeNoteBody, type NoteDoc } from '@/lib/notesStore';
import { CopyTextButton } from './CopyTextButton';

export interface NotesTabProps {
  notes: readonly NoteDoc[];
  onCreateNote: (title?: string, body?: string) => void;
  onUpdateNote: (id: string, patch: { title?: string; body?: string }) => void;
  onDeleteNote: (id: string) => void;
}

/**
 * Comms ▸ Notes: a master-detail list of notes. The text lives in the engine; this tab keeps only
 * which note is open, so every edit goes straight to `onUpdateNote`.
 */
export function NotesTab({ notes, onCreateNote, onUpdateNote, onDeleteNote }: NotesTabProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = notes.find((note) => note.id === selectedId);

  if (selected === undefined) {
    return <NotesList notes={notes} onCreate={() => onCreateNote()} onSelect={setSelectedId} />;
  }
  return (
    <NoteDetail
      note={selected}
      onBack={() => setSelectedId(null)}
      onUpdate={onUpdateNote}
      onDelete={(id) => {
        onDeleteNote(id);
        setSelectedId(null);
      }}
    />
  );
}

interface NotesListProps {
  notes: readonly NoteDoc[];
  onCreate: () => void;
  onSelect: (id: string) => void;
}

function NotesList({ notes, onCreate, onSelect }: NotesListProps) {
  return (
    <div className="space-y-3 p-2" data-testid="notes-tab">
      <ActionButton className="w-full lg:max-w-none" onClick={onCreate}>
        New Note
      </ActionButton>
      {notes.length === 0 ? (
        <p className="p-3 text-sm text-muted-foreground">No notes yet. Start one with New Note.</p>
      ) : (
        <ul className="space-y-2" aria-label="Notes">
          {notes.map((note) => (
            <li key={note.id}>
              <NoteRow note={note} onSelect={onSelect} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function NoteRow({ note, onSelect }: { note: NoteDoc; onSelect: (id: string) => void }) {
  return (
    <ActionButton
      variant="outline"
      className="h-auto w-full justify-between gap-2 py-2 text-left lg:max-w-none"
      onClick={() => onSelect(note.id)}
    >
      <span className="truncate">{note.title || 'Untitled note'}</span>
      <span className="flex shrink-0 gap-1">
        {note.hasFaultDump ? (
          <StatusBadge tone="danger" compact>
            FAULT DUMP
          </StatusBadge>
        ) : null}
        {note.updatedAtMs > note.createdAtMs ? (
          <StatusBadge tone="neutral" compact>
            Updated
          </StatusBadge>
        ) : null}
      </span>
    </ActionButton>
  );
}

interface NoteDetailProps {
  note: NoteDoc;
  onBack: () => void;
  onUpdate: (id: string, patch: { title?: string; body?: string }) => void;
  onDelete: (id: string) => void;
}

function NoteDetail({ note, onBack, onUpdate, onDelete }: NoteDetailProps) {
  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-2" data-testid="note-detail">
      <div className="flex shrink-0 items-center justify-between gap-2">
        <ActionButton variant="ghost" onClick={onBack}>
          Back to Notes
        </ActionButton>
        <CopyTextButton
          label="Copy note"
          getText={() => note.body}
          disabled={note.body === ''}
          className="min-h-[44px]"
        />
      </div>
      <div className="shrink-0 space-y-1">
        <Label htmlFor="note-title">Title</Label>
        <InputControls.SearchField
          type="text"
          clearable={false}
          ariaLabel="Note title"
          inputProps={{ id: 'note-title' }}
          value={note.title}
          onChange={(title) => onUpdate(note.id, { title })}
        />
      </div>
      <LargeBodyWarning body={note.body} />
      <InputControls.TextArea
        ariaLabel="Note body"
        rows={12}
        className="min-h-[7rem] flex-1 resize-none"
        value={note.body}
        onChange={(body) => onUpdate(note.id, { body })}
      />
      <ActionButton variant="destructive" className="shrink-0" onClick={() => onDelete(note.id)}>
        Delete
      </ActionButton>
    </div>
  );
}

/** A non-blocking notice for a very large body; the text itself is never truncated. */
function LargeBodyWarning({ body }: { body: string }) {
  if (!isLargeNoteBody(body)) return null;
  return (
    <div className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
      <StatusBadge tone="caution" compact>
        Large note
      </StatusBadge>
      <span>This note is very large. The full text is kept.</span>
    </div>
  );
}
