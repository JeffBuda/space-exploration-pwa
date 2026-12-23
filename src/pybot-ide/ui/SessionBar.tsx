import { ActionButton } from '@/components/elements/ActionButton';
import { SearchField } from '@/components/elements/InputControls';
import { StatusBadge } from '@/components/elements/StatusBadge';
import type { SessionOrigin } from '../state/ideState';
import { COMPACT_BUTTON } from './density';
import type { IdeElement } from './element';

interface SessionBarProps {
  readonly seed: string;
  readonly origin: SessionOrigin;
  readonly seedDraft: string;
  readonly onSeedDraftChange: (draft: string) => void;
  readonly onApplySeed: () => void;
  readonly onOpenLoadSave: () => void;
  readonly onResetGame: () => void;
  readonly showWhitespace: boolean;
  readonly onToggleWhitespace: () => void;
  readonly referenceOpen: boolean;
  readonly onToggleReference: () => void;
}

type SeedPickerProps = Pick<SessionBarProps, 'seedDraft' | 'onSeedDraftChange' | 'onApplySeed'>;

function SeedPicker({ seedDraft, onSeedDraftChange, onApplySeed }: SeedPickerProps): IdeElement {
  return (
    <div className="flex items-center gap-1.5">
      <SearchField
        value={seedDraft}
        onChange={onSeedDraftChange}
        clearable={false}
        type="text"
        ariaLabel="Seed"
        placeholder="Seed"
        className="w-24"
      />
      <ActionButton
        variant="outline"
        size="sm"
        className={COMPACT_BUTTON}
        title="Start a brand-new test game from this seed"
        onClick={onApplySeed}
      >
        New game
      </ActionButton>
    </div>
  );
}

function OriginBadge({ origin, seed }: Pick<SessionBarProps, 'origin' | 'seed'>): IdeElement {
  return (
    <StatusBadge tone={origin === 'save' ? 'caution' : 'neutral'} compact>
      {origin === 'save' ? `From a game save (${seed})` : `New game (${seed})`}
    </StatusBadge>
  );
}

function TestGameGroup(props: SessionBarProps): IdeElement {
  return (
    <div role="group" aria-label="Test game" className="flex flex-wrap items-center gap-1.5">
      <SeedPicker
        seedDraft={props.seedDraft}
        onSeedDraftChange={props.onSeedDraftChange}
        onApplySeed={props.onApplySeed}
      />
      <ActionButton
        variant="outline"
        size="sm"
        className={COMPACT_BUTTON}
        title="Copy a real saved game into the test game"
        onClick={props.onOpenLoadSave}
      >
        Load game save…
      </ActionButton>
      <ActionButton
        variant="outline"
        size="sm"
        className={COMPACT_BUTTON}
        title="Put the test game back to where it started"
        onClick={props.onResetGame}
      >
        Reset game
      </ActionButton>
      <OriginBadge origin={props.origin} seed={props.seed} />
    </div>
  );
}

function ViewGroup(props: SessionBarProps): IdeElement {
  return (
    <div role="group" aria-label="View" className="flex items-center gap-1.5">
      <ActionButton
        variant={props.showWhitespace ? 'secondary' : 'ghost'}
        size="sm"
        className={COMPACT_BUTTON}
        aria-pressed={props.showWhitespace}
        onClick={props.onToggleWhitespace}
      >
        Whitespace
      </ActionButton>
      <ActionButton
        variant={props.referenceOpen ? 'secondary' : 'ghost'}
        size="sm"
        className={COMPACT_BUTTON}
        aria-pressed={props.referenceOpen}
        onClick={props.onToggleReference}
      >
        Reference
      </ActionButton>
    </div>
  );
}

/** Everything about the test game the scripts run against, then the editor's view toggles. */
export function SessionBar(props: SessionBarProps): IdeElement {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <TestGameGroup {...props} />
      <ViewGroup {...props} />
    </div>
  );
}
