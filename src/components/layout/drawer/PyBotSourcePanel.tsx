import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import type { PyBotTrialOutcome } from '@/lib/pybotRuntime';
import type { Diagnostic } from '@/pybot/check/diagnostic';

const MAX_DIFF_LINES = 24;

interface DiffLine {
  readonly kind: 'add' | 'remove';
  readonly lineNumber: number;
  readonly text: string;
}

/** Compact line-by-line drift summary comparing the last verified snapshot to the current draft. */
function computeLineDrift(baseline: string, current: string): readonly DiffLine[] {
  const prev = baseline.split('\n');
  const next = current.split('\n');
  const maxLen = Math.max(prev.length, next.length);
  const diff: DiffLine[] = [];
  for (let i = 0; i < maxLen; i += 1) {
    const hasPrev = i < prev.length;
    const hasNext = i < next.length;
    if (hasPrev && hasNext && prev[i] === next[i]) continue;
    if (hasPrev) diff.push({ kind: 'remove', lineNumber: i + 1, text: prev[i] });
    if (hasNext) diff.push({ kind: 'add', lineNumber: i + 1, text: next[i] });
  }
  return diff;
}

export function DiagnosticsList({ diagnostics }: { readonly diagnostics: readonly Diagnostic[] }) {
  if (diagnostics.length === 0) {
    return (
      <StatusBadge tone="success" compact data-testid="pybot-check-badge">
        0 errors
      </StatusBadge>
    );
  }
  return (
    <div className="space-y-1.5">
      <StatusBadge tone="danger" compact data-testid="pybot-check-badge">
        {diagnostics.length} {diagnostics.length === 1 ? 'error' : 'errors'}
      </StatusBadge>
      <ul className="space-y-1 text-xs text-destructive" data-testid="pybot-diagnostics">
        {diagnostics.map((item) => (
          <li key={`${item.code}-${item.span.line}-${item.span.col}`}>
            Line {item.span.line}:{item.span.col} — {item.message}
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface DriftDiffPanelProps {
  readonly baseline: string;
  readonly current: string;
  readonly canApply: boolean;
  readonly onRevert: () => void;
  readonly onApplyPatch: () => void;
}

/** Displays line-level drift from `lastVerifiedSnapshot` with Revert and Apply Patch actions. */
export function DriftDiffPanel({
  baseline,
  current,
  canApply,
  onRevert,
  onApplyPatch,
}: DriftDiffPanelProps) {
  const lines = computeLineDrift(baseline, current);
  if (lines.length === 0) return null;
  const added = lines.filter((line) => line.kind === 'add').length;
  const removed = lines.length - added;
  const shown = lines.slice(0, MAX_DIFF_LINES);
  const hiddenCount = lines.length - shown.length;

  return (
    <div
      data-testid="pybot-drift-diff"
      className="space-y-2 rounded-lg border border-warning/50 bg-warning-bg/20 p-2 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium text-foreground">Modified since last verified snapshot</span>
        <StatusBadge tone="caution" compact>
          +{added} / -{removed}
        </StatusBadge>
      </div>
      <pre className="max-h-32 overflow-auto rounded bg-background/80 p-1.5 font-mono text-xs leading-snug">
        {shown.map((line, index) => (
          <span
            key={`${line.kind}-${line.lineNumber}-${index}`}
            className={line.kind === 'add' ? 'block text-success' : 'block text-destructive'}
          >
            {line.kind === 'add' ? '+' : '-'} L{line.lineNumber}: {line.text}
          </span>
        ))}
        {hiddenCount > 0 ? (
          <span className="block text-muted-foreground">… +{hiddenCount} more changes</span>
        ) : null}
      </pre>
      <div className="flex flex-wrap items-center gap-2">
        <ActionButton type="button" variant="outline" size="sm" onClick={onRevert}>
          Revert
        </ActionButton>
        <ActionButton
          type="button"
          variant="secondary"
          size="sm"
          disabled={!canApply}
          onClick={onApplyPatch}
        >
          Apply Patch
        </ActionButton>
      </div>
    </div>
  );
}

export function TrialResultView({ trial }: { readonly trial: PyBotTrialOutcome }) {
  const commandLabel = trial.commandText ?? 'None';
  const planned =
    trial.plannedActionTypes.length > 0 ? trial.plannedActionTypes.join(', ') : 'None';
  return (
    <div
      className="space-y-1.5 rounded-lg border border-border bg-background/60 p-2 text-xs"
      data-testid="pybot-trial-result"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium text-foreground">Trial result</span>
        <StatusBadge tone={trial.ok ? 'success' : 'danger'} compact>
          {trial.ok ? 'OK' : 'FAULT'}
        </StatusBadge>
      </div>
      <div className="text-muted-foreground">
        Command: <span className="font-mono text-foreground">{commandLabel}</span>
      </div>
      <div className="text-muted-foreground">
        Planned: <span className="font-mono text-foreground">{planned}</span>
      </div>
      <div className="text-muted-foreground">
        Instructions: <span className="font-mono text-foreground">{trial.instructionsUsed}</span>
      </div>
      {trial.fault ? (
        <p className="text-destructive">
          {trial.fault.kind} L{trial.fault.line}: {trial.fault.message}
        </p>
      ) : null}
      {trial.consoleLines.length > 0 ? (
        <pre className="max-h-24 overflow-auto rounded bg-muted/50 p-1.5 font-mono text-xs text-foreground">
          {trial.consoleLines.join('\n')}
        </pre>
      ) : null}
    </div>
  );
}
