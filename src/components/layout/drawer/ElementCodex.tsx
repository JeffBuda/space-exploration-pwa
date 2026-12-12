import { useMemo, useState } from 'react';
import { CodexCellSheet } from '@/components/codex/CodexCellSheet';
import { CodexList } from '@/components/codex/CodexList';
import { CodexTable } from '@/components/codex/CodexTable';
import { WhereNextCard } from '@/components/codex/WhereNextCard';
import { PillGroup } from '@/components/elements/InputControls';
import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { useCodexViewport } from '@/hooks/useCodexViewport';
import { codexEntries, type CodexEntry, type CodexHint, type WhereNextView } from '@/lib/codexView';

interface ElementCodexProps {
  /** Atomic numbers discovered so far, live from the reducer. */
  discoveredElementIds: readonly number[];
  /** Undiscovered atomic numbers that a revealed system hints at. */
  hintedElementIds?: readonly number[];
  /** For each hinted element, the cheapest revealed system that hints at it. */
  hintSources?: Readonly<Record<number, CodexHint>>;
  /** The advisor's best destinations, best first. */
  whereNext?: readonly WhereNextView[];
  onGoToDestination?: (nodeId: string) => void;
}

type CodexLayout = 'table' | 'list';

const LAYOUT_OPTIONS = [
  { value: 'table', label: 'Table' },
  { value: 'list', label: 'List' },
];

function CodexSummary({ count }: { count: number }) {
  const complete = count >= 118;
  return (
    <div className="rounded-lg border border-border/50 bg-background/20 p-2">
      <div className="mb-1 flex items-center justify-between">
        <p className="text-xs font-medium text-secondary-foreground">Discovery Codex</p>
        <StatusBadge tone={complete ? 'success' : 'neutral'} compact>
          {count} / 118
        </StatusBadge>
      </div>
      <ProgressMeter
        value={Math.min(100, (count / 118) * 100)}
        label="Discovery Progress"
        showValue
      />
      {complete ? <p className="mt-1 text-label text-success">ENDLESS MODE UNLOCKED</p> : null}
    </div>
  );
}

/**
 * ElementCodex — "Where next?" picks, then the 118-element Codex as a zoomable table or a
 * list, with a detail sheet per element. Rendered inside the Goals (Achievements) tab.
 */
export function ElementCodex({
  discoveredElementIds,
  hintedElementIds = [],
  hintSources,
  whereNext = [],
  onGoToDestination,
}: ElementCodexProps) {
  const entries = useMemo(
    () => codexEntries(discoveredElementIds, hintedElementIds, hintSources),
    [discoveredElementIds, hintedElementIds, hintSources]
  );
  const viewport = useCodexViewport();
  const [layout, setLayout] = useState<CodexLayout>('table');
  const [selected, setSelected] = useState<CodexEntry | null>(null);
  return (
    <section aria-label="Discovery Codex" className="space-y-2">
      <CodexSummary count={discoveredElementIds.length} />
      {onGoToDestination ? <WhereNextCard picks={whereNext} onGo={onGoToDestination} /> : null}
      <PillGroup
        ariaLabel="Codex view"
        value={layout}
        options={LAYOUT_OPTIONS}
        onChange={(value) => {
          if (value === 'table' || value === 'list') setLayout(value);
        }}
      />
      {layout === 'table' ? (
        <CodexTable
          entries={entries}
          zoomed={viewport.zoomed}
          onToggleZoom={viewport.toggleZoom}
          onSelect={setSelected}
        />
      ) : (
        <CodexList entries={entries} onSelect={setSelected} />
      )}
      <CodexCellSheet
        entry={selected}
        onClose={() => {
          setSelected(null);
        }}
      />
    </section>
  );
}
