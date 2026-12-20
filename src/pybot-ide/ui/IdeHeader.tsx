import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import type { IdeElement } from './element';

interface IdeHeaderProps {
  readonly problemCount: number;
  readonly onStarter: () => void;
}

export function IdeHeader({ problemCount, onStarter }: IdeHeaderProps): IdeElement {
  return (
    <header className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
      <h1 className="text-base font-semibold">PyBotIDE</h1>
      <div className="flex items-center gap-2">
        {problemCount === 0 ? (
          <StatusBadge tone="success">Check passes</StatusBadge>
        ) : (
          <StatusBadge tone="danger">{`${problemCount} to fix`}</StatusBadge>
        )}
        <ActionButton variant="outline" size="sm" onClick={onStarter}>
          Starter script
        </ActionButton>
      </div>
    </header>
  );
}
