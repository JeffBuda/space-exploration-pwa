import { ActionButton } from '@/components/elements/ActionButton';
import { SelectField } from '@/components/elements/SelectField';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { isDirty, type LibraryScript } from '../state/ideState';
import { COMPACT_BUTTON } from './density';
import type { IdeElement } from './element';

interface ScriptTabsProps {
  /** The open scripts, left to right. */
  readonly tabs: readonly LibraryScript[];
  /** Scripts in the library that have no tab. */
  readonly closed: readonly LibraryScript[];
  readonly activeId: string;
  readonly onSelect: (id: string) => void;
  readonly onClose: (id: string) => void;
  readonly onNew: () => void;
}

interface TabProps {
  readonly entry: LibraryScript;
  readonly active: boolean;
  readonly onSelect: (id: string) => void;
  readonly onClose: (id: string) => void;
}

function TabLabel({ entry }: { readonly entry: LibraryScript }): IdeElement {
  const problems = entry.problems.length;
  return (
    <>
      <span className="max-w-40 truncate">{entry.record.name}</span>
      {isDirty(entry) ? (
        <span role="img" aria-label="Unsaved changes" className="text-warning">
          ●
        </span>
      ) : null}
      {problems === 0 ? null : (
        <StatusBadge tone="danger" compact>
          {`${problems} to fix`}
        </StatusBadge>
      )}
    </>
  );
}

/** The mouse close ×. Hidden from the tab list and the tab order, because a tablist may hold only tabs; keyboard users press Delete on the tab. */
function CloseTabButton({
  name,
  onClose,
}: {
  readonly name: string;
  readonly onClose: () => void;
}): IdeElement {
  return (
    <ActionButton
      variant="ghost"
      size="sm"
      iconOnly
      aria-label={`Close ${name}`}
      aria-hidden="true"
      tabIndex={-1}
      className="h-8 min-h-0 w-7 min-w-0 rounded-none rounded-tr-md px-0 text-base leading-none"
      onClick={onClose}
    >
      ×
    </ActionButton>
  );
}

function ScriptTab({ entry, active, onSelect, onClose }: TabProps): IdeElement {
  const { id, name } = entry.record;
  return (
    <div
      role="presentation"
      className={`flex shrink-0 items-center rounded-t-md border border-b-0 border-border ${active ? 'border-t-2 border-t-primary bg-background text-foreground' : 'bg-muted/40 text-muted-foreground hover:bg-muted/70'}`}
    >
      <ActionButton
        variant="ghost"
        size="sm"
        role="tab"
        aria-selected={active}
        aria-label={name}
        title="Press Delete to close this tab"
        className={`${COMPACT_BUTTON} gap-1.5 rounded-none rounded-tl-md pr-1 text-xs`}
        onClick={() => {
          onSelect(id);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Delete') onClose(id);
        }}
      >
        <TabLabel entry={entry} />
      </ActionButton>
      <CloseTabButton
        name={name}
        onClose={() => {
          onClose(id);
        }}
      />
    </div>
  );
}

function OpenScriptPicker({
  closed,
  onSelect,
}: Pick<ScriptTabsProps, 'closed' | 'onSelect'>): IdeElement | null {
  if (closed.length === 0) return null;
  return (
    <SelectField
      ariaLabel="Open a closed script"
      value=""
      onChange={onSelect}
      options={[
        { value: '', label: 'Open script…' },
        ...closed.map((entry) => ({ value: entry.record.id, label: entry.record.name })),
      ]}
      className="w-40 shrink-0"
      selectClassName="h-8 min-h-0 text-xs"
    />
  );
}

/** The open scripts as editor tabs, VS Code style: the front one joins the editor below it, each has a close ×. */
export function ScriptTabs({
  tabs,
  closed,
  activeId,
  onSelect,
  onClose,
  onNew,
}: ScriptTabsProps): IdeElement {
  return (
    <div className="flex min-w-0 items-end gap-1">
      <div
        role="tablist"
        aria-label="Open scripts"
        className="flex min-w-0 items-end gap-0.5 overflow-x-auto"
      >
        {tabs.map((entry): IdeElement => (
          <ScriptTab
            key={entry.record.id}
            entry={entry}
            active={entry.record.id === activeId}
            onSelect={onSelect}
            onClose={onClose}
          />
        ))}
      </div>
      <ActionButton
        variant="ghost"
        size="sm"
        aria-label="New script"
        title="New script (starts from the default AutoPylot script)"
        className={`${COMPACT_BUTTON} mb-0.5 shrink-0 px-2 text-base`}
        onClick={onNew}
      >
        +
      </ActionButton>
      <OpenScriptPicker closed={closed} onSelect={onSelect} />
    </div>
  );
}
