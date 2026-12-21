import { StatusBadge } from '@/components/elements/StatusBadge';
import type { JsonObject } from '@/pybot/runner';
import type { IdeElement } from './element';

interface MemoryPanelProps {
  readonly memory: JsonObject;
  readonly isTrialPreview: boolean;
}

export function MemoryPanel({ memory, isTrialPreview }: MemoryPanelProps): IdeElement {
  return (
    <section aria-label="Memory" className="flex flex-col gap-1.5 overflow-auto px-3 py-2 text-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold">Memory</h2>
        {isTrialPreview ? (
          <StatusBadge tone="caution" compact>
            Trial preview
          </StatusBadge>
        ) : null}
      </div>
      <pre
        aria-label="Memory JSON"
        className="max-h-48 overflow-auto rounded bg-muted/40 p-2 font-mono text-xs"
      >
        {JSON.stringify(memory, null, 2)}
      </pre>
    </section>
  );
}
