import type { JsonObject } from '@/pybot/runner';
import type { IdeElement } from './element';

interface MemoryPanelProps {
  readonly memory: JsonObject;
}

export function MemoryPanel({ memory }: MemoryPanelProps): IdeElement {
  return (
    <pre aria-label="Memory JSON" className="p-2 font-mono text-xs">
      {JSON.stringify(memory, null, 2)}
    </pre>
  );
}
