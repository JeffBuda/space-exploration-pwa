import { useSyncExternalStore } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { InstructionTraceBlock } from '@/components/elements/InstructionTraceBlock';
import { StatusBadge, type StatusTone } from '@/components/elements/StatusBadge';
import { ScrollableList } from '@/components/ui/ScrollableList';
import {
  clearPyBotVmLog,
  getPyBotVmLogSnapshot,
  PYBOT_VM_LOG_MAX_ENTRIES,
  subscribePyBotVmLog,
  type PyBotVmLogEntry,
} from '@/lib/pybotVmLog';
import { formatTrace } from '@/pybot/vm/traceFormat';
import { CopyTextButton } from './CopyTextButton';
import { formatLogTimestamp, pybotVmLogToText } from './logFormat';

function toneOf(entry: PyBotVmLogEntry): StatusTone {
  if (entry.faultKind) return 'danger';
  if (entry.workerReset || entry.debugEvent) return 'caution';
  return 'neutral';
}

/** The run's instruction trace, when it is one of the newest runs that still holds one. */
function PyBotVmTrace({ entry }: { entry: PyBotVmLogEntry }) {
  if (entry.trace === undefined || entry.trace.length === 0) return null;
  return <InstructionTraceBlock trace={entry.trace} format={formatTrace} />;
}

function PyBotVmRow({ entry }: { entry: PyBotVmLogEntry }) {
  return (
    <div
      data-testid="pybot-vm-log-entry"
      className="rounded-lg border border-border bg-muted/30 p-2 text-label"
    >
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span className="font-mono text-muted-foreground">
          {formatLogTimestamp(entry.timestampMs)}
        </span>
        <div className="flex flex-wrap items-center gap-1">
          <StatusBadge tone={toneOf(entry)} compact className="h-5 text-label font-bold uppercase">
            {`${entry.entityKind}:${entry.entityId}`}
          </StatusBadge>
          {entry.faultKind ? (
            <StatusBadge tone="danger" compact className="h-5 text-label font-bold">
              {entry.faultKind}
            </StatusBadge>
          ) : null}
          {entry.debugEvent ? (
            <StatusBadge tone="caution" compact className="h-5 text-label font-bold">
              {`debug: ${entry.debugEvent}`}
            </StatusBadge>
          ) : null}
          {entry.workerReset ? (
            <StatusBadge tone="caution" compact className="h-5 text-label font-bold">
              Worker reset
            </StatusBadge>
          ) : null}
        </div>
      </div>
      <p className="mt-1 font-medium break-words text-foreground">{entry.message}</p>
      <p className="mt-0.5 font-mono text-muted-foreground">
        {`instr ${String(entry.instructions)} · stack ${String(entry.peakStack)} · alloc ${String(entry.allocations)} · mem ${String(entry.memoryBytes)} B · ${entry.elapsedMs.toFixed(1)} ms`}
        {entry.checkDurationMs !== undefined
          ? ` · check ${entry.checkDurationMs.toFixed(1)} ms`
          : ''}
      </p>
      <PyBotVmTrace entry={entry} />
    </div>
  );
}

/** Pure PythonVM telemetry view: instructions/tick, stack, allocations, memory, faults, debug no-ops, worker resets. */
export function PyBotVmLogPanel({ entries }: { entries: readonly PyBotVmLogEntry[] }) {
  const visible = entries.slice(-PYBOT_VM_LOG_MAX_ENTRIES).reverse();
  const faultCount = entries.filter((entry) => entry.faultKind !== undefined).length;
  const resetCount = entries.filter((entry) => entry.workerReset === true).length;
  return (
    <div className="space-y-2" data-testid="pybot-vm-log">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone="neutral" compact>
          {`${String(entries.length)} events`}
        </StatusBadge>
        {faultCount > 0 ? (
          <StatusBadge tone="danger" compact>
            {`${String(faultCount)} faults`}
          </StatusBadge>
        ) : null}
        {resetCount > 0 ? (
          <StatusBadge tone="caution" compact>
            {`${String(resetCount)} resets`}
          </StatusBadge>
        ) : null}
        <CopyTextButton
          label="Copy PythonVM Log"
          getText={() => pybotVmLogToText(entries)}
          disabled={entries.length === 0}
        />
        <ActionButton
          variant="ghost"
          size="sm"
          disabled={entries.length === 0}
          onClick={() => clearPyBotVmLog()}
        >
          Clear
        </ActionButton>
      </div>
      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">No PythonVM telemetry yet</p>
      ) : (
        <ScrollableList
          aria-label="PythonVM telemetry log"
          maxHeight="max-h-[300px]"
          className="space-y-1 pr-1"
        >
          {visible.map((entry) => (
            <PyBotVmRow key={entry.id} entry={entry} />
          ))}
        </ScrollableList>
      )}
    </div>
  );
}

/** Live PythonVM log subscribed via `useSyncExternalStore` (zero `useEffect`). */
export function PyBotVmLogSection() {
  const entries = useSyncExternalStore(
    subscribePyBotVmLog,
    getPyBotVmLogSnapshot,
    getPyBotVmLogSnapshot
  );
  return <PyBotVmLogPanel entries={entries} />;
}
