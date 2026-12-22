import { ActionButton } from '@/components/elements/ActionButton';
import { SelectField } from '@/components/elements/SelectField';
import { StatusBadge, type StatusTone } from '@/components/elements/StatusBadge';
import {
  filterIdeLogs,
  type IdeLogCategory,
  type IdeLogEntry,
  type IdeLogFilter,
} from '../sim/ideLogs';
import type { IdeElement } from './element';

interface IdeLogPanelProps {
  readonly entries: readonly IdeLogEntry[];
  readonly filter: IdeLogFilter;
  readonly onFilterChange: (filter: IdeLogFilter) => void;
  readonly onClear: () => void;
}

const FILTER_OPTIONS: readonly { readonly value: IdeLogFilter; readonly label: string }[] =
  Object.freeze([
    Object.freeze({ value: 'all', label: 'All' }),
    Object.freeze({ value: 'probe', label: 'Probe' }),
    Object.freeze({ value: 'autopylot', label: 'AutoPylot' }),
    Object.freeze({ value: 'pythonvm', label: 'PythonVM' }),
    Object.freeze({ value: 'fault', label: 'Fault' }),
  ]);

const CATEGORY_LABEL: Readonly<Record<IdeLogCategory, string>> = Object.freeze({
  probe: 'Probe',
  autopylot: 'AutoPylot',
  pythonvm: 'PythonVM',
  fault: 'Fault',
});

const CATEGORY_TONE: Readonly<Record<IdeLogCategory, StatusTone>> = Object.freeze({
  probe: 'action',
  autopylot: 'success',
  pythonvm: 'neutral',
  fault: 'danger',
});

function parseLogFilter(value: string): IdeLogFilter {
  if (value === 'probe' || value === 'autopylot' || value === 'pythonvm' || value === 'fault') {
    return value;
  }
  return 'all';
}

function LogEntryList({ entries }: { readonly entries: readonly IdeLogEntry[] }): IdeElement {
  return (
    <div
      role="log"
      aria-label="Log entries"
      className="max-h-40 min-h-16 overflow-auto rounded bg-muted/30 p-2 font-mono text-xs"
    >
      {entries.length === 0 ? (
        <p className="text-muted-foreground">No log entries for this filter.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {entries.map((entry) => (
            <li key={entry.id} className="flex flex-wrap items-center gap-1.5">
              <StatusBadge tone={CATEGORY_TONE[entry.category]} compact>
                {CATEGORY_LABEL[entry.category]}
              </StatusBadge>
              <span className="text-[11px] text-muted-foreground">{entry.timestamp}</span>
              <span className="text-foreground">{entry.message}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function IdeLogPanel({
  entries,
  filter,
  onFilterChange,
  onClear,
}: IdeLogPanelProps): IdeElement {
  const visible = filterIdeLogs(entries, filter);
  return (
    <section
      aria-label="Log Output"
      className="flex flex-col gap-1.5 overflow-auto px-3 py-2 text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-semibold">Log Output</h2>
        <div className="flex items-center gap-1.5">
          <SelectField
            value={filter}
            onChange={(value) => {
              onFilterChange(parseLogFilter(value));
            }}
            options={FILTER_OPTIONS}
            ariaLabel="Log category filter"
            className="w-32"
          />
          <ActionButton variant="ghost" size="sm" onClick={onClear}>
            Clear
          </ActionButton>
        </div>
      </div>
      <LogEntryList entries={visible} />
    </section>
  );
}
