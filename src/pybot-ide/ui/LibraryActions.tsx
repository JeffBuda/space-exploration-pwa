import { ActionButton } from '@/components/elements/ActionButton';
import { COMPACT_BUTTON } from './density';
import type { IdeElement } from './element';

interface LibraryActionsProps {
  readonly canAct: boolean;
  readonly onRename: () => void;
  readonly onImport: () => void;
  readonly onExport: () => void;
}

/** File actions for the script in front. Import works with no tab open; the others need one. */
export function LibraryActions({
  canAct,
  onRename,
  onImport,
  onExport,
}: LibraryActionsProps): IdeElement {
  return (
    <div role="group" aria-label="Script file" className="flex items-center gap-1.5">
      <ActionButton
        variant="ghost"
        size="sm"
        className={COMPACT_BUTTON}
        disabled={!canAct}
        onClick={onRename}
      >
        Rename
      </ActionButton>
      <ActionButton variant="ghost" size="sm" className={COMPACT_BUTTON} onClick={onImport}>
        Import
      </ActionButton>
      <ActionButton
        variant="ghost"
        size="sm"
        className={COMPACT_BUTTON}
        disabled={!canAct}
        onClick={onExport}
      >
        Export
      </ActionButton>
    </div>
  );
}
