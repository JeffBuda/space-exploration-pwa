import { InstructionTraceBlock } from '@/components/elements/InstructionTraceBlock';
import { ScrollRegion } from '@/components/ui/ScrollRegion';
import { formatTrace } from '@/pybot/vm/traceFormat';
import { newestFirst, vmRunTitle, type VmRun } from '../state/vmRuns';
import type { IdeElement } from './element';

interface VmRunsPanelProps {
  readonly runs: readonly VmRun[];
}

function VmRunRow({ run }: { readonly run: VmRun }): IdeElement {
  return (
    <li data-testid="vm-run" className="rounded border border-border p-2 text-xs">
      <p className="font-semibold">{vmRunTitle(run)}</p>
      <InstructionTraceBlock trace={run.trace} format={formatTrace} />
    </li>
  );
}

/** The PythonVM filter of the Game log: each kept Trial run or Step, newest first, with its instruction trace. */
export function VmRunsPanel({ runs }: VmRunsPanelProps): IdeElement {
  return (
    <ScrollRegion
      aria-label="PythonVM runs"
      data-testid="vm-runs"
      className="min-h-0 flex-1 overflow-y-auto"
    >
      {runs.length === 0 ? (
        <p className="p-2 text-xs text-muted-foreground">
          No runs yet. Run a Trial run or a Step to see every instruction the VM ran.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {newestFirst(runs).map((run) => (
            <VmRunRow key={run.id} run={run} />
          ))}
        </ul>
      )}
    </ScrollRegion>
  );
}
