import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge, type StatusTone } from '@/components/elements/StatusBadge';
import { codexStatusLine, type CodexEntry } from '@/lib/codexView';

export interface CodexListProps {
  entries: readonly CodexEntry[];
  onSelect: (entry: CodexEntry) => void;
}

const TONE: Record<CodexEntry['status'], StatusTone> = {
  discovered: 'success',
  hinted: 'caution',
  unknown: 'neutral',
};

/** One element per row, in atomic order: the keyboard and screen-reader friendly view. */
export function CodexList({ entries, onSelect }: CodexListProps) {
  return (
    <ul
      aria-label="Elements"
      className="max-h-[360px] space-y-1 overflow-y-auto overscroll-contain"
    >
      {entries.map((entry) => (
        <li key={entry.element.symbol}>
          <ActionButton
            variant="ghost"
            className="w-full justify-start gap-2 lg:max-w-none"
            onClick={() => onSelect(entry)}
          >
            <StatusBadge tone={TONE[entry.status]} compact className="w-9 justify-center">
              {entry.element.symbol}
            </StatusBadge>
            <span className="min-w-0 flex-1 truncate text-left text-sm">{entry.element.name}</span>
            <span className="truncate text-label text-muted-foreground">
              {codexStatusLine(entry)}
            </span>
          </ActionButton>
        </li>
      ))}
    </ul>
  );
}
