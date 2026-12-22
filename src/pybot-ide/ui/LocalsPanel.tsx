import { useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import type { DebugFrame, DebugLocal } from '@/pybot/vm/debugTypes';
import type { IdeElement } from './element';

interface LocalsPanelProps {
  readonly frame: DebugFrame | null;
}

interface SplitAccumulator {
  readonly items: readonly string[];
  readonly current: string;
  readonly depth: number;
  readonly quote: string | null;
}

const EXPANDABLE_TYPES: readonly string[] = Object.freeze(['list', 'dict', 'tuple']);
const OPEN_BRACKETS = '([{';
const CLOSE_BRACKETS = ')]}';

function stepUnquotedChar(acc: SplitAccumulator, ch: string): SplitAccumulator {
  if (ch === "'" || ch === '"') {
    return { ...acc, current: acc.current + ch, quote: ch };
  }
  if (OPEN_BRACKETS.includes(ch)) {
    return { ...acc, current: acc.current + ch, depth: acc.depth + 1 };
  }
  if (CLOSE_BRACKETS.includes(ch)) {
    return { ...acc, current: acc.current + ch, depth: Math.max(0, acc.depth - 1) };
  }
  if (ch === ',' && acc.depth === 0) {
    const trimmed = acc.current.trim();
    return { ...acc, items: trimmed === '' ? acc.items : [...acc.items, trimmed], current: '' };
  }
  return { ...acc, current: acc.current + ch };
}

function stepSplitChar(acc: SplitAccumulator, ch: string): SplitAccumulator {
  if (acc.quote !== null) {
    return { ...acc, current: acc.current + ch, quote: ch === acc.quote ? null : acc.quote };
  }
  return stepUnquotedChar(acc, ch);
}

interface PreviewEntry {
  readonly id: string;
  readonly label: string;
}

function splitTopLevelItems(repr: string): readonly PreviewEntry[] {
  const inner = repr.trim().slice(1, -1).trim();
  if (inner === '') return [];
  const init: SplitAccumulator = { items: [], current: '', depth: 0, quote: null };
  const result = inner.split('').reduce(stepSplitChar, init);
  const tail = result.current.trim();
  const raw = tail === '' ? result.items : [...result.items, tail];
  return raw.map((item, pos) => ({ id: `${pos}:${item}`, label: `[${pos}] ${item}` }));
}

function ExpandedItems({
  name,
  items,
}: {
  readonly name: string;
  readonly items: readonly PreviewEntry[];
}): IdeElement {
  return (
    <ul
      aria-label={`${name} items`}
      className="ml-4 flex flex-col gap-0.5 rounded bg-muted/40 px-2 py-1 font-mono text-[11px]"
    >
      {items.length === 0 ? (
        <li className="text-muted-foreground">(empty)</li>
      ) : (
        items.map((entry) => <li key={`${name}-${entry.id}`}>{entry.label}</li>)
      )}
    </ul>
  );
}

function LocalRow({
  local,
  expanded,
  onToggle,
}: {
  readonly local: DebugLocal;
  readonly expanded: boolean;
  readonly onToggle: () => void;
}): IdeElement {
  const expandable = EXPANDABLE_TYPES.includes(local.typeName);
  return (
    <li className="flex flex-col gap-1 border-b border-border/60 py-1 last:border-b-0">
      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
        <div className="flex items-center gap-1.5">
          {expandable ? (
            <ActionButton
              variant="ghost"
              size="sm"
              aria-expanded={expanded}
              aria-label={`Inspect ${local.name}`}
              onClick={onToggle}
            >
              {expanded ? '▾' : '▸'}
            </ActionButton>
          ) : null}
          <span className="font-semibold text-foreground">{local.name}</span>
          <StatusBadge tone="neutral" compact>
            {local.typeName}
          </StatusBadge>
        </div>
        <span className="truncate text-muted-foreground">{local.repr}</span>
      </div>
      {expanded && expandable ? (
        <ExpandedItems name={local.name} items={splitTopLevelItems(local.repr)} />
      ) : null}
    </li>
  );
}

function LocalsBody({
  frame,
  expanded,
  onToggle,
}: {
  readonly frame: DebugFrame | null;
  readonly expanded: readonly string[];
  readonly onToggle: (name: string) => void;
}): IdeElement {
  if (frame === null) {
    return (
      <p className="text-xs text-muted-foreground">
        Hit Run on a breakpoint() or click Pause / Next Step to inspect locals.
      </p>
    );
  }
  if (frame.locals.length === 0) {
    return <p className="text-xs text-muted-foreground">No local variables in this frame yet.</p>;
  }
  return (
    <ul aria-label="Local variables" className="flex flex-col">
      {frame.locals.map((local) => (
        <LocalRow
          key={local.name}
          local={local}
          expanded={expanded.includes(local.name)}
          onToggle={() => {
            onToggle(local.name);
          }}
        />
      ))}
    </ul>
  );
}

export function LocalsPanel({ frame }: LocalsPanelProps): IdeElement {
  const [expanded, setExpanded] = useState<readonly string[]>([]);
  const toggleName = (name: string): void => {
    setExpanded((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]
    );
  };
  return (
    <section aria-label="Locals" className="flex flex-col gap-1.5 overflow-auto px-3 py-2 text-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold">Locals</h2>
        {frame === null ? null : (
          <StatusBadge tone="action" compact>
            {`${frame.name} · L${frame.line}`}
          </StatusBadge>
        )}
      </div>
      <LocalsBody frame={frame} expanded={expanded} onToggle={toggleName} />
    </section>
  );
}
