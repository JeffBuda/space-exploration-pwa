import { Maximize2, Minimize2 } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import type { PyBotFaultSlice, PyBotJsonObject } from '@/engine/gameStateMachine.types';
import { checkPyBotScript, type PyBotTrialOutcome } from '@/lib/pybotRuntime';
import { CopyTextButton } from './CopyTextButton';
import { DiagnosticsList, DriftDiffPanel, TrialResultView } from './PyBotSourcePanel';
import { SettingsGroup } from './SettingsGroup';

const LazyPyBotCodeEditor = lazy(() => import('./PyBotCodeEditor'));

export interface PyBotEditorShellProps {
  /** Stable identifier for the edited entity/script; changing it remounts CodeMirror cleanly. */
  readonly editorKey: string;
  readonly scriptName: string;
  readonly source: string;
  readonly lastVerifiedSnapshot: string;
  readonly memory: PyBotJsonObject;
  readonly fault?: PyBotFaultSlice | null;
  readonly trial?: PyBotTrialOutcome | null;
  readonly onChange: (nextSource: string) => void;
  readonly onApplyPatch: (nextSource: string) => void;
}

function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

function buildMemoryDumpText(scriptName: string, memory: PyBotJsonObject): string {
  const serialized = JSON.stringify(memory);
  return JSON.stringify(
    { scriptName, memoryBytes: utf8ByteLength(serialized), keys: Object.keys(memory), memory },
    null,
    2
  );
}

function EditorToolbar({
  scriptName,
  memory,
  isFullScreen,
  onToggleFullScreen,
}: {
  readonly scriptName: string;
  readonly memory: PyBotJsonObject;
  readonly isFullScreen: boolean;
  readonly onToggleFullScreen: () => void;
}) {
  const memoryBytes = utf8ByteLength(JSON.stringify(memory));
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <CopyTextButton
        label={`Dump memory (${memoryBytes} B)`}
        getText={() => buildMemoryDumpText(scriptName, memory)}
        className="min-h-[44px]"
      />
      <ActionButton
        type="button"
        variant="outline"
        size="sm"
        data-testid="pybot-fullscreen-toggle"
        aria-label={isFullScreen ? 'Exit full-screen editor' : 'Full-Screen Editor'}
        aria-pressed={isFullScreen}
        onClick={onToggleFullScreen}
      >
        {isFullScreen ? (
          <>
            <Minimize2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Exit Full-Screen
          </>
        ) : (
          <>
            <Maximize2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Full-Screen Editor
          </>
        )}
      </ActionButton>
    </div>
  );
}

function EditorFallback({ source }: { readonly source: string }) {
  return (
    <pre
      data-testid="pybot-source-pre"
      className="max-h-48 overflow-auto rounded-lg border border-border bg-background/80 p-2 font-mono text-xs leading-relaxed text-foreground"
    >
      {source}
    </pre>
  );
}

function PatchSection({
  lastVerifiedSnapshot,
  source,
  canApply,
  onRevert,
  onApply,
}: {
  readonly lastVerifiedSnapshot: string;
  readonly source: string;
  readonly canApply: boolean;
  readonly onRevert: () => void;
  readonly onApply: () => void;
}) {
  if (lastVerifiedSnapshot !== '' && source !== lastVerifiedSnapshot) {
    return (
      <DriftDiffPanel
        baseline={lastVerifiedSnapshot}
        current={source}
        canApply={canApply}
        onRevert={onRevert}
        onApplyPatch={onApply}
      />
    );
  }
  if (lastVerifiedSnapshot === '' && source.trim() !== '') {
    return (
      <div className="flex items-center justify-end">
        <ActionButton
          type="button"
          variant="secondary"
          size="sm"
          disabled={!canApply}
          onClick={onApply}
        >
          Apply Patch
        </ActionButton>
      </div>
    );
  }
  return null;
}

function FaultNotice({ fault }: { readonly fault: PyBotFaultSlice | null }) {
  if (fault === null) return null;
  return (
    <div
      data-testid="pybot-editor-fault"
      className="rounded-lg border border-destructive/50 bg-destructive/10 p-2 text-xs text-destructive"
    >
      Fault L{fault.line}: {fault.kind} — {fault.message}
    </div>
  );
}

function EditorFrame({
  isFullScreen,
  scriptName,
  children,
}: {
  readonly isFullScreen: boolean;
  readonly scriptName: string;
  readonly children: React.ReactNode;
}) {
  if (!isFullScreen) {
    return <SettingsGroup label={`Source: ${scriptName}`}>{children}</SettingsGroup>;
  }
  return (
    <div
      data-testid="pybot-fullscreen-overlay"
      role="region"
      aria-label={`Full-screen editor: ${scriptName}`}
      className="fixed inset-0 z-50 flex flex-col gap-2 overflow-y-auto bg-background p-3"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
        <span className="truncate text-sm font-semibold text-foreground">{scriptName}</span>
      </div>
      {children}
    </div>
  );
}

/**
 * Shared in-game PyBot editor shell used by both Ship `AutoPylot` (`PyBotTab`) and
 * Probe Detail (`DronesTab`). Lazy-loads CodeMirror 6, provides pure-UI Full-Screen
 * overlay toggle, live Check diagnostics, `lastVerifiedSnapshot` drift diff / Revert /
 * Apply Patch, and one-tap iOS-safe clipboard memory dump. Zero `useEffect`.
 */
export function PyBotEditorShell({
  editorKey,
  scriptName,
  source,
  lastVerifiedSnapshot,
  memory,
  fault = null,
  trial = null,
  onChange,
  onApplyPatch,
}: PyBotEditorShellProps) {
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [revision, setRevision] = useState(0);

  const checkOutcome = checkPyBotScript(source);
  const diagnostics = checkOutcome.ok ? [] : checkOutcome.diagnostics;
  const faultLine = fault?.line ?? null;

  const handleRevert = () => {
    onChange(lastVerifiedSnapshot);
    setRevision((value) => value + 1);
  };

  const handleApply = () => {
    if (checkOutcome.ok) onApplyPatch(source);
  };

  return (
    <EditorFrame isFullScreen={isFullScreen} scriptName={scriptName}>
      <div className={isFullScreen ? 'flex min-h-0 flex-1 flex-col gap-3' : 'space-y-2.5'}>
        <EditorToolbar
          scriptName={scriptName}
          memory={memory}
          isFullScreen={isFullScreen}
          onToggleFullScreen={() => setIsFullScreen((value) => !value)}
        />
        <DiagnosticsList diagnostics={diagnostics} />
        <FaultNotice fault={fault} />
        <Suspense fallback={<EditorFallback source={source} />}>
          <LazyPyBotCodeEditor
            key={`${editorKey}:${revision}:${faultLine ?? 'ok'}`}
            initialSource={source}
            onChange={onChange}
            faultLine={faultLine}
            ariaLabel={`${scriptName} Python editor`}
            className={isFullScreen ? 'min-h-[260px] flex-1' : 'max-h-64 min-h-[180px]'}
          />
        </Suspense>
        <PatchSection
          lastVerifiedSnapshot={lastVerifiedSnapshot}
          source={source}
          canApply={checkOutcome.ok}
          onRevert={handleRevert}
          onApply={handleApply}
        />
        {trial !== null ? <TrialResultView trial={trial} /> : null}
      </div>
    </EditorFrame>
  );
}
