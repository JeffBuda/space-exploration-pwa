import { ActionButton } from '@/components/elements/ActionButton';
import { SearchField } from '@/components/elements/InputControls';
import type { IdeElement } from './element';

interface SessionBarProps {
  readonly seedDraft: string;
  readonly onSeedDraftChange: (draft: string) => void;
  readonly onApplySeed: () => void;
  readonly onOpenForkSave: () => void;
  readonly showWhitespace: boolean;
  readonly onToggleWhitespace: () => void;
  readonly referenceOpen: boolean;
  readonly onToggleReference: () => void;
}

function SeedPicker({
  seedDraft,
  onSeedDraftChange,
  onApplySeed,
}: Pick<SessionBarProps, 'seedDraft' | 'onSeedDraftChange' | 'onApplySeed'>): IdeElement {
  return (
    <div className="flex items-center gap-1.5">
      <SearchField
        value={seedDraft}
        onChange={onSeedDraftChange}
        clearable={false}
        type="text"
        ariaLabel="Seed"
        placeholder="Seed"
        className="w-28"
      />
      <ActionButton variant="outline" size="sm" onClick={onApplySeed}>
        New seed
      </ActionButton>
    </div>
  );
}

export function SessionBar({
  seedDraft,
  onSeedDraftChange,
  onApplySeed,
  onOpenForkSave,
  showWhitespace,
  onToggleWhitespace,
  referenceOpen,
  onToggleReference,
}: SessionBarProps): IdeElement {
  return (
    <div role="group" aria-label="Simulation session" className="flex flex-wrap items-center gap-2">
      <SeedPicker
        seedDraft={seedDraft}
        onSeedDraftChange={onSeedDraftChange}
        onApplySeed={onApplySeed}
      />
      <ActionButton variant="outline" size="sm" onClick={onOpenForkSave}>
        Fork save
      </ActionButton>
      <ActionButton
        variant={showWhitespace ? 'secondary' : 'outline'}
        size="sm"
        aria-pressed={showWhitespace}
        onClick={onToggleWhitespace}
      >
        Whitespace
      </ActionButton>
      <ActionButton
        variant={referenceOpen ? 'secondary' : 'outline'}
        size="sm"
        aria-pressed={referenceOpen}
        onClick={onToggleReference}
      >
        Reference
      </ActionButton>
    </div>
  );
}
