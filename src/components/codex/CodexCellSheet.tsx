import { ModalSheet } from '@/components/elements/ModalSheet';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { codexStatusLine, type CodexEntry } from '@/lib/codexView';

export interface CodexCellSheetProps {
  entry: CodexEntry | null;
  onClose: () => void;
}

/** Detail for one element: its name, rarity and what the player knows about finding it. */
export function CodexCellSheet({ entry, onClose }: CodexCellSheetProps) {
  const { element } = entry ?? {};
  return (
    <ModalSheet
      variant="sheet"
      explicitDismiss
      open={entry !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={element ? `${element.name} (${element.symbol})` : undefined}
      description={element ? `Element ${element.atomicNumber}` : undefined}
      primaryActionLabel="Done"
      onPrimaryAction={onClose}
      secondaryActionLabel=""
    >
      {entry && element ? (
        <>
          <StatusBadge tone="neutral">{element.rarity}</StatusBadge>
          <p className="text-sm text-foreground">{codexStatusLine(entry)}</p>
        </>
      ) : null}
    </ModalSheet>
  );
}
