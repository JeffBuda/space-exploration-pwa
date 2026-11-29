import { ScrollableList } from '@/components/ui/ScrollableList';

export interface LogEntry {
  timestamp: number;
  phase: string;
  message: string;
}

interface LogTabProps {
  logEntries?: LogEntry[];
}

export function LogTab({ logEntries = [] }: LogTabProps) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-secondary-foreground">Captain's Log</p>
      {logEntries.length === 0 ? (
        <p className="text-sm text-muted-foreground">Log Empty</p>
      ) : (
        <ScrollableList maxHeight="max-h-[300px]" className="space-y-1 pr-1">
          {[...logEntries].reverse().map((entry, idx) => (
            <div
              key={`${entry.timestamp}-${idx}`}
              className="rounded-lg border border-border bg-muted/30 p-2 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-muted-foreground">
                  {new Date(entry.timestamp).toLocaleTimeString()}
                </span>
                <span className="rounded-full bg-secondary px-2 py-0.5 text-[9px] font-bold uppercase text-secondary-foreground">
                  {entry.phase}
                </span>
              </div>
              <p className="mt-1 text-foreground">{entry.message}</p>
            </div>
          ))}
        </ScrollableList>
      )}
    </div>
  );
}
