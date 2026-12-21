import { StatusBadge } from '@/components/elements/StatusBadge';
import type { PyBotTrialOutcome } from '@/lib/pybotRuntime';
import type { Diagnostic } from '@/pybot/check/diagnostic';
import { SettingsGroup } from './SettingsGroup';

export interface PyBotSourcePanelProps {
  readonly scriptName: string;
  readonly source: string;
  readonly diagnostics: readonly Diagnostic[];
  readonly trial: PyBotTrialOutcome | null;
}

function DiagnosticsList({ diagnostics }: { readonly diagnostics: readonly Diagnostic[] }) {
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

function TrialResultView({ trial }: { readonly trial: PyBotTrialOutcome }) {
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

/** Read-only source view, static check diagnostics, and latest trial run readout. */
export function PyBotSourcePanel({
  scriptName,
  source,
  diagnostics,
  trial,
}: PyBotSourcePanelProps) {
  return (
    <SettingsGroup label={`Source: ${scriptName}`}>
      <DiagnosticsList diagnostics={diagnostics} />
      <pre
        data-testid="pybot-source-pre"
        className="max-h-48 overflow-auto rounded-lg border border-border bg-background/80 p-2 font-mono text-xs leading-relaxed text-foreground"
      >
        {source}
      </pre>
      {trial ? <TrialResultView trial={trial} /> : null}
    </SettingsGroup>
  );
}
