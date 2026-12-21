import { ActionButton } from '@/components/elements/ActionButton';
import type { PyBotConsoleEntry, PyBotConsoleKind } from '@/lib/pybotConsole';
import { SettingsGroup } from './SettingsGroup';

export interface PyBotConsolePanelProps {
  readonly entries: readonly PyBotConsoleEntry[];
  readonly onClear: () => void;
}

const KIND_CLASS: Readonly<Record<PyBotConsoleKind, string>> = {
  print: 'text-foreground',
  command: 'text-primary',
  fault: 'text-destructive',
  lifecycle: 'text-muted-foreground',
};

/** Displays the separate PyBot console ring buffer with a Clear action. */
export function PyBotConsolePanel({ entries, onClear }: PyBotConsolePanelProps) {
  return (
    <SettingsGroup label="Console">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">
          {entries.length} {entries.length === 1 ? 'line' : 'lines'}
        </span>
        <ActionButton
          type="button"
          variant="outline"
          onClick={onClear}
          disabled={entries.length === 0}
        >
          Clear
        </ActionButton>
      </div>
      {entries.length === 0 ? (
        <p className="text-xs text-muted-foreground">No console output yet.</p>
      ) : (
        <ul
          data-testid="pybot-console-list"
          className="max-h-40 space-y-1 overflow-auto rounded-lg border border-border bg-background/80 p-2 font-mono text-xs"
        >
          {entries.map((entry) => (
            <li key={entry.id} className={KIND_CLASS[entry.kind]}>
              <span className="mr-1.5 text-muted-foreground">[{entry.kind}]</span>
              {entry.message}
            </li>
          ))}
        </ul>
      )}
    </SettingsGroup>
  );
}
