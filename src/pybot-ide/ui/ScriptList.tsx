import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import type { LibraryScript } from '../state/ideState';
import type { IdeElement } from './element';

interface ScriptListProps {
  readonly scripts: readonly LibraryScript[];
  readonly activeId: string;
  readonly onSelect: (id: string) => void;
}

export function ScriptList({ scripts, activeId, onSelect }: ScriptListProps): IdeElement {
  return (
    <ul aria-label="Scripts" className="flex flex-wrap gap-2">
      {scripts.map((entry): IdeElement => (
        <li key={entry.record.id}>
          <ScriptChoice entry={entry} active={entry.record.id === activeId} onSelect={onSelect} />
        </li>
      ))}
    </ul>
  );
}

interface ScriptChoiceProps {
  readonly entry: LibraryScript;
  readonly active: boolean;
  readonly onSelect: (id: string) => void;
}

function ScriptChoice({ entry, active, onSelect }: ScriptChoiceProps): IdeElement {
  const problems = entry.problems.length;
  return (
    <ActionButton
      variant={active ? 'secondary' : 'outline'}
      size="sm"
      aria-current={active ? 'true' : undefined}
      onClick={() => {
        onSelect(entry.record.id);
      }}
    >
      {entry.record.name}
      <StatusBadge tone={problems === 0 ? 'success' : 'danger'} compact>
        {problems === 0 ? 'OK' : `${problems} to fix`}
      </StatusBadge>
    </ActionButton>
  );
}
