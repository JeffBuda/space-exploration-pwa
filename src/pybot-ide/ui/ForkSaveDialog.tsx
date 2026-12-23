import { useId, useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { FileInput } from '@/components/elements/InputControls';
import { ModalSheet } from '@/components/elements/ModalSheet';
import type { IdeElement } from './element';

interface ForkSaveDialogProps {
  readonly problem: string | null;
  readonly onFile: (file: File) => void;
  readonly onPaste: (json: string) => void;
  readonly onLoadLocal: () => void;
  readonly onClose: () => void;
}

function ForkPasteField({
  value,
  onChange,
}: {
  readonly value: string;
  readonly onChange: (next: string) => void;
}): IdeElement {
  const textareaId = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={textareaId} className="text-xs font-medium">
        Paste save JSON
      </label>
      <textarea
        id={textareaId}
        aria-label="Paste save JSON"
        rows={5}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        className="w-full rounded-md border border-border bg-background p-2 font-mono text-xs"
        placeholder='{"schema":"space_idle_save_v1",...}'
      />
    </div>
  );
}

function ForkActions({
  onFile,
  onLoadLocal,
}: {
  readonly onFile: (file: File) => void;
  readonly onLoadLocal: () => void;
}): IdeElement {
  return (
    <div className="flex flex-wrap gap-2">
      <FileInput
        accept=".json,application/json"
        triggerLabel="Choose save file…"
        onChange={onFile}
      />
      <ActionButton variant="outline" size="sm" onClick={onLoadLocal}>
        Use this browser’s game save
      </ActionButton>
    </div>
  );
}

export function ForkSaveDialog({
  problem,
  onFile,
  onPaste,
  onLoadLocal,
  onClose,
}: ForkSaveDialogProps): IdeElement {
  const [pasteDraft, setPasteDraft] = useState('');
  const handlePaste = (): void => {
    onPaste(pasteDraft);
  };
  const handleOpenChange = (open: boolean): void => {
    if (!open) onClose();
  };
  return (
    <ModalSheet
      title="Load a game save into the test game"
      description="Copies a real saved game into the IDE so you can try a script in the middle of a playthrough. Your real save is never changed. Reset game returns to this loaded save."
      primaryActionLabel="Load pasted JSON"
      onPrimaryAction={handlePaste}
      primaryActionDisabled={pasteDraft.trim() === ''}
      secondaryActionLabel="Cancel"
      onSecondaryAction={onClose}
      onOpenChange={handleOpenChange}
    >
      <ForkActions onFile={onFile} onLoadLocal={onLoadLocal} />
      <ForkPasteField value={pasteDraft} onChange={setPasteDraft} />
      {problem === null ? null : (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}
    </ModalSheet>
  );
}
