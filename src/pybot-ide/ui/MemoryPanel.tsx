import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { PYBOT_LIMITS } from '@/pybot/limits';
import type { JsonObject } from '@/pybot/runner';
import type { IdeElement } from './element';

interface MemoryPanelProps {
  readonly memory: JsonObject;
  readonly isTrialPreview: boolean;
  readonly isDebugPaused?: boolean;
}

const utf8Bytes = (text: string): number => new TextEncoder().encode(text).length;

function meterTone(percent: number): 'success' | 'caution' | 'danger' {
  if (percent >= 85) return 'danger';
  return percent >= 60 ? 'caution' : 'success';
}

function MemoryKeyList({ memory }: { readonly memory: JsonObject }): IdeElement | null {
  const entries = Object.entries(memory);
  if (entries.length === 0) return null;
  return (
    <ul aria-label="Memory keys" className="flex flex-wrap gap-1.5 text-[11px]">
      {entries.map(([key, value]) => {
        const bytes = utf8Bytes(JSON.stringify(value));
        return (
          <li key={key} className="rounded bg-muted px-1.5 py-0.5 font-mono">
            {`${key}: ${bytes} B`}
          </li>
        );
      })}
    </ul>
  );
}

function MemoryHeader({
  isDebugPaused,
  isTrialPreview,
}: {
  readonly isDebugPaused: boolean;
  readonly isTrialPreview: boolean;
}): IdeElement {
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-xs font-semibold">Memory</h2>
      <div className="flex items-center gap-1.5">
        {isDebugPaused ? (
          <StatusBadge tone="action" compact>
            Paused
          </StatusBadge>
        ) : null}
        {isTrialPreview ? (
          <StatusBadge tone="caution" compact>
            Trial preview
          </StatusBadge>
        ) : null}
      </div>
    </div>
  );
}

export function MemoryPanel({
  memory,
  isTrialPreview,
  isDebugPaused = false,
}: MemoryPanelProps): IdeElement {
  const bytes = utf8Bytes(JSON.stringify(memory));
  const limit = PYBOT_LIMITS.memoryBytes;
  const percent = Math.min(100, (bytes / limit) * 100);
  return (
    <section aria-label="Memory" className="flex flex-col gap-1.5 overflow-auto px-3 py-2 text-sm">
      <MemoryHeader isDebugPaused={isDebugPaused} isTrialPreview={isTrialPreview} />
      <ProgressMeter
        value={percent}
        tone={meterTone(percent)}
        label={`${bytes} / ${limit} B`}
        ariaLabel="Memory byte usage"
        showValue
      />
      <MemoryKeyList memory={memory} />
      <pre
        aria-label="Memory JSON"
        className="max-h-40 overflow-auto rounded bg-muted/40 p-2 font-mono text-xs"
      >
        {JSON.stringify(memory, null, 2)}
      </pre>
    </section>
  );
}
