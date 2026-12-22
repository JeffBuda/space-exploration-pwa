import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import type { PyBotCounters, PyBotFault, PyBotMode } from '@/pybot/runner';
import type { RunSummary } from '../sim/session';
import type { IdeElement } from './element';

interface ConsolePanelProps {
  readonly summary: RunSummary | null;
  readonly consoleLines: readonly string[];
  readonly counters: PyBotCounters;
  readonly pybotMode: PyBotMode;
  readonly lastCommands: readonly string[];
  readonly onCopyDump: () => void;
}

function modeTone(mode: PyBotMode): 'neutral' | 'success' | 'danger' | 'caution' {
  if (mode === 'ACTIVE') return 'success';
  if (mode === 'FAULT') return 'danger';
  return mode === 'PAUSED' ? 'caution' : 'neutral';
}

function FaultDetails({
  fault,
  onCopyDump,
}: {
  readonly fault: PyBotFault;
  readonly onCopyDump: () => void;
}): IdeElement {
  return (
    <div
      role="alert"
      className="flex flex-col gap-1.5 rounded border border-destructive/40 bg-destructive/10 p-2 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold">{`${fault.kind}: ${fault.message}`}</span>
        <ActionButton variant="outline" size="sm" onClick={onCopyDump}>
          Copy dump
        </ActionButton>
      </div>
      <span>{`Line ${fault.line}, Col ${fault.col}`}</span>
      {fault.stack.length === 0 ? null : (
        <ul aria-label="Call stack" className="list-disc pl-4 font-mono">
          {fault.stack.map((frame) => (
            <li key={`${frame.name}:${frame.line}:${frame.col}`}>
              {`${frame.name} (line ${frame.line}, col ${frame.col})`}
            </li>
          ))}
        </ul>
      )}
      {fault.memoryKeys.length === 0 ? null : (
        <p className="text-muted-foreground">
          {`Memory keys: ${fault.memoryKeys.map((entry) => `${entry.key} (${entry.bytes} B)`).join(', ')}`}
        </p>
      )}
    </div>
  );
}

function modeLabel(mode: RunSummary['mode']): string {
  if (mode === 'trial') return 'Trial run';
  return mode === 'debug' ? 'Debug' : 'Step';
}

function SummaryDetails({
  summary,
  onCopyDump,
}: {
  readonly summary: RunSummary;
  readonly onCopyDump: () => void;
}): IdeElement {
  const label = modeLabel(summary.mode);
  const actionsText = summary.actionTypes.length > 0 ? summary.actionTypes.join(', ') : 'none';
  return (
    <div className="flex flex-col gap-1 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{`${label}: ${summary.status}`}</span>
        {summary.usage === null ? null : (
          <span className="text-muted-foreground">
            {`Instructions: ${summary.usage.instructions}`}
          </span>
        )}
      </div>
      {summary.status === 'check-error' ? (
        <p role="alert">{`${summary.diagnostics.length} Check error(s) must be fixed before running.`}</p>
      ) : (
        <p className="font-mono">{`Command: ${summary.commandText} · Actions: ${actionsText}`}</p>
      )}
      {summary.fault === null ? null : (
        <FaultDetails fault={summary.fault} onCopyDump={onCopyDump} />
      )}
    </div>
  );
}

function ConsoleHeader({
  pybotMode,
  counters,
}: {
  readonly pybotMode: PyBotMode;
  readonly counters: PyBotCounters;
}): IdeElement {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
      <StatusBadge tone={modeTone(pybotMode)} compact>
        {pybotMode}
      </StatusBadge>
      <span className="text-muted-foreground">
        {`Runs: ${counters.runs} · Commands: ${counters.commandsSent}`}
      </span>
    </div>
  );
}

export function ConsolePanel({
  summary,
  consoleLines,
  counters,
  pybotMode,
  lastCommands,
  onCopyDump,
}: ConsolePanelProps): IdeElement {
  return (
    <section
      aria-label="Console and last command"
      className="flex flex-col gap-2 overflow-auto px-3 py-2 text-sm"
    >
      <ConsoleHeader pybotMode={pybotMode} counters={counters} />
      {summary === null ? (
        <p className="text-xs text-muted-foreground">
          Run Trial run or Step to inspect output and planned actions.
        </p>
      ) : (
        <SummaryDetails summary={summary} onCopyDump={onCopyDump} />
      )}
      {consoleLines.length === 0 ? null : (
        <pre
          aria-label="Console output"
          className="max-h-32 overflow-auto rounded bg-muted/40 p-2 font-mono text-xs"
        >
          {consoleLines.join('\n')}
        </pre>
      )}
      {lastCommands.length === 0 ? null : (
        <p className="truncate text-[11px] text-muted-foreground">
          {`Recent: ${lastCommands.slice(-5).join(' → ')}`}
        </p>
      )}
    </section>
  );
}
