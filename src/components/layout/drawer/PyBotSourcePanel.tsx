import { lazy, Suspense } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { ConfirmAction } from '@/components/elements/ConfirmAction';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { Textarea as SourceTextBox } from '@/components/ui/textarea';
import type { PyBotTrialOutcome } from '@/lib/pybotRuntime';
import type { ScriptTarget } from '@/pybot/check/check';
import type { Diagnostic } from '@/pybot/check/diagnostic';
import { SettingsGroup } from './SettingsGroup';

const LazyPyBotCodeEditor = lazy(() => import('./PyBotCodeEditor'));

export interface PyBotSourcePanelProps {
  readonly editorKey: string;
  readonly scriptName: string;
  readonly source: string;
  readonly target?: ScriptTarget;
  readonly isBuiltIn: boolean;
  readonly isModified: boolean;
  readonly hasUnsavedChanges: boolean;
  readonly saveError: string | null;
  readonly diagnostics: readonly Diagnostic[];
  readonly trial: PyBotTrialOutcome | null;
  readonly onChangeSource: (next: string) => void;
  readonly onSave: () => void;
  readonly onClone: () => void;
  readonly onCreateNew: () => void;
  readonly onResetDefault: () => void;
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

/** Editable Python source editor with lazy CodeMirror syntax highlighting, static check diagnostics, and trial readout. */
export function PyBotSourcePanel(props: PyBotSourcePanelProps) {
  const {
    editorKey,
    scriptName,
    source,
    target,
    isBuiltIn,
    isModified,
    hasUnsavedChanges,
    saveError,
    diagnostics,
    trial,
    onChangeSource,
    onSave,
    onClone,
    onCreateNew,
    onResetDefault,
  } = props;

  const ariaLabel = `Python source for ${scriptName}`;

  return (
    <SettingsGroup label={`Editor: ${scriptName}`} cardClassName="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <DiagnosticsList diagnostics={diagnostics} />
        {isModified ? (
          <StatusBadge tone="caution" compact data-testid="pybot-modified-badge">
            Modified
          </StatusBadge>
        ) : null}
        {hasUnsavedChanges ? (
          <StatusBadge tone="neutral" compact data-testid="pybot-unsaved-badge">
            Unsaved
          </StatusBadge>
        ) : null}
      </div>
      <Suspense
        fallback={
          <SourceTextBox
            value={source}
            onChange={(event) => onChangeSource(event.target.value)}
            aria-label={ariaLabel}
            spellCheck={false}
            rows={12}
            data-testid="pybot-source-editor"
            className="max-h-72 overflow-auto font-mono text-xs leading-relaxed"
          />
        }
      >
        <LazyPyBotCodeEditor
          key={editorKey}
          initialSource={source}
          ariaLabel={ariaLabel}
          target={target}
          onChange={onChangeSource}
        />
      </Suspense>
      {saveError ? <p className="text-xs text-destructive">{saveError}</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        <ActionButton
          type="button"
          variant="secondary"
          onClick={onSave}
          disabled={!hasUnsavedChanges}
          data-testid="pybot-save-script"
        >
          Save changes
        </ActionButton>
        <ActionButton
          type="button"
          variant="outline"
          onClick={onClone}
          data-testid="pybot-clone-script"
        >
          Clone
        </ActionButton>
        <ActionButton
          type="button"
          variant="outline"
          onClick={onCreateNew}
          data-testid="pybot-new-script"
        >
          New script
        </ActionButton>
        {isBuiltIn ? (
          <ConfirmAction
            label="Reset to Default"
            variant="destructive"
            tone="danger"
            title={`Reset ${scriptName} to default?`}
            description="Restores the original stock Python script and resets AutoPylot config to defaults."
            confirmLabel="Reset to Default"
            onConfirm={onResetDefault}
          />
        ) : null}
      </div>
      {trial ? <TrialResultView trial={trial} /> : null}
    </SettingsGroup>
  );
}
