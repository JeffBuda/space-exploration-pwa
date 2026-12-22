import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge, type StatusTone } from '@/components/elements/StatusBadge';
import { ScrollableList } from '@/components/ui/ScrollableList';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { ActiveProbe, ProbeLogEntry, ProbeStatus } from '@/engine/probe.types';
import { formatWholeNumber } from '@/lib/formatNumber';
import { probeName, rangeLeftLY } from '@/lib/probeView';
import { lookup } from '@/lib/records';
import { PyBotEditorShell } from './PyBotEditorShell';
import { SettingsGroup } from './SettingsGroup';

export interface DroneDetailPaneProps {
  readonly state: GameState;
  readonly probe: ActiveProbe;
  readonly onBack: () => void;
  readonly onUpdateProbeScript: (payload: {
    readonly probeId: string;
    readonly scriptName: string;
    readonly source: string;
    readonly lastVerifiedSnapshot?: string;
  }) => void;
  readonly onClearProbeFault: (probeId: string) => void;
}

const STATUS_META: Readonly<
  Record<ProbeStatus, { readonly label: string; readonly tone: StatusTone }>
> = {
  active: { label: 'Active', tone: 'success' },
  traveling: { label: 'Traveling', tone: 'action' },
  faulted: { label: 'Faulted', tone: 'danger' },
};

const LOG_LEVEL_TONE: Readonly<Record<ProbeLogEntry['level'], StatusTone>> = {
  info: 'neutral',
  warn: 'caution',
  error: 'danger',
};

function headingLabel(probe: ActiveProbe): string {
  return probe.resolvedDirection !== probe.direction
    ? `${probe.direction} (fallback ${probe.resolvedDirection})`
    : probe.direction;
}

function ProbeLogsSection({ logs }: { readonly logs: readonly ProbeLogEntry[] }) {
  return (
    <SettingsGroup label="Probe logs">
      <div data-testid="probe-detail-logs">
        {logs.length === 0 ? (
          <p className="text-xs text-muted-foreground">No emitted probe logs yet.</p>
        ) : (
          <ScrollableList maxHeight="max-h-48" className="space-y-1.5 pr-1">
            {[...logs].reverse().map((entry, index) => (
              <div
                key={`${entry.atSeconds}-${entry.level}-${index}`}
                className="rounded-lg border border-border bg-background/70 p-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-muted-foreground">
                    T+{formatWholeNumber(Math.floor(entry.atSeconds))}s
                  </span>
                  <StatusBadge tone={LOG_LEVEL_TONE[entry.level]} compact>
                    {entry.level.toUpperCase()}
                  </StatusBadge>
                </div>
                <p className="mt-1 break-words text-foreground">{entry.message}</p>
              </div>
            ))}
          </ScrollableList>
        )}
      </div>
    </SettingsGroup>
  );
}

function ProbeFaultRow({
  probe,
  onClearProbeFault,
}: {
  readonly probe: ActiveProbe;
  readonly onClearProbeFault: (probeId: string) => void;
}) {
  if (probe.status !== 'faulted') return null;
  const faultText = probe.fault
    ? `${probe.fault.kind} L${probe.fault.line}: ${probe.fault.message}`
    : 'Probe faulted.';
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
      <span className="text-xs text-destructive">{faultText}</span>
      <ActionButton
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => onClearProbeFault(probe.id)}
      >
        Clear Fault
      </ActionButton>
    </div>
  );
}

/** Per-probe detail pane: telemetry, embedded PyBotEditorShell, and strictly per-probe emitted logs. */
export function DroneDetailPane({
  state,
  probe,
  onBack,
  onUpdateProbeScript,
  onClearProbeFault,
}: DroneDetailPaneProps) {
  const [draft, setDraft] = useState<{ readonly id: string; readonly text: string } | null>(null);
  const currentSource = draft !== null && draft.id === probe.id ? draft.text : probe.source;
  const badge = STATUS_META[probe.status];
  const currentSystem =
    lookup(state.universeNodes, probe.currentNodeId)?.name ?? probe.currentNodeId;
  const nextSystem = lookup(state.universeNodes, probe.legToNodeId)?.name ?? probe.legToNodeId;

  return (
    <div data-testid="probe-detail-pane" className="space-y-3 p-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ActionButton type="button" variant="outline" size="sm" onClick={onBack}>
          <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Back to Drones
        </ActionButton>
        <StatusBadge tone={badge.tone} compact data-testid="probe-detail-status">
          {badge.label}
        </StatusBadge>
      </div>
      <SettingsGroup label={`${probeName(probe.tierId)} (${probe.id})`}>
        <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
          <span>Heading: {headingLabel(probe)}</span>
          <span>
            Range: {rangeLeftLY(probe)} / {probe.maxRangeLY} LY
          </span>
          <span>System: {currentSystem}</span>
          <span>Next leg: {nextSystem}</span>
          <span>Systems: {formatWholeNumber(probe.discoveredCount)}</span>
          <span>
            Bodies: {formatWholeNumber(probe.bodiesScannedCount)} · Elements:{' '}
            {formatWholeNumber(probe.elementsCatalogedCount)}
          </span>
        </div>
        <ProbeFaultRow probe={probe} onClearProbeFault={onClearProbeFault} />
      </SettingsGroup>
      <PyBotEditorShell
        editorKey={`probe-${probe.id}`}
        scriptName={probe.scriptName}
        source={currentSource}
        lastVerifiedSnapshot={probe.lastVerifiedSnapshot}
        memory={probe.memory}
        fault={probe.fault}
        onChange={(text) => setDraft({ id: probe.id, text })}
        onApplyPatch={(nextSource) => {
          onUpdateProbeScript({
            probeId: probe.id,
            scriptName: probe.scriptName,
            source: nextSource,
            lastVerifiedSnapshot: nextSource,
          });
          setDraft({ id: probe.id, text: nextSource });
        }}
      />
      <ProbeLogsSection logs={probe.logs} />
    </div>
  );
}
