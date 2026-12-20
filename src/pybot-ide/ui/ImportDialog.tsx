import type { ClipboardEvent } from 'react';
import { FileInput, SearchField } from '@/components/elements/InputControls';
import { ModalSheet } from '@/components/elements/ModalSheet';
import type { IdeElement } from './element';

interface ImportDialogProps {
  readonly problem: string | null;
  readonly onFile: (file: File) => void;
  readonly onPaste: (text: string) => void;
  readonly onClose: () => void;
}

export function ImportDialog({ problem, onFile, onPaste, onClose }: ImportDialogProps): IdeElement {
  return (
    <ModalSheet
      title="Import a script"
      description="Choose a .py file, or paste the script text into the box."
      primaryActionLabel=""
      secondaryActionLabel="Cancel"
      onSecondaryAction={onClose}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <FileInput
        accept=".py,text/x-python,text/plain"
        triggerLabel="Choose a .py file"
        onChange={onFile}
      />
      <PasteBox onPaste={onPaste} />
      {problem === null ? null : (
        <p role="alert" className="text-sm">
          {problem}
        </p>
      )}
    </ModalSheet>
  );
}

/**
 * Takes a whole pasted script in one go. Typed characters are dropped, so the field only ever holds what was pasted.
 */
function PasteBox({ onPaste }: { readonly onPaste: (text: string) => void }): IdeElement {
  return (
    <SearchField
      value=""
      onChange={() => undefined}
      clearable={false}
      type="text"
      ariaLabel="Paste script text"
      placeholder="Paste script text here"
      inputProps={{
        onPaste: (event: ClipboardEvent<HTMLInputElement>) => {
          event.preventDefault();
          onPaste(event.clipboardData.getData('text/plain'));
        },
      }}
    />
  );
}
