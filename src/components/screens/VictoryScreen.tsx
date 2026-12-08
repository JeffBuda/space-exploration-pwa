import { StatusBadge } from '@/components/elements/StatusBadge';
import { NewRunConfirm } from '@/components/game/NewRunConfirm';
import { ActionButton } from '@/components/elements/ActionButton';
import { ActionDockGrid } from '@/components/elements/ActionDockGrid';
import { Sparkles, ArrowLeft } from 'lucide-react';

export interface PrestigeStats {
  systemsDiscovered: number;
  planetsDiscovered: number;
  totalResourcesMined: number;
}

export interface VictoryScreenProps {
  prestige?: PrestigeStats;
}

/**
 * VictoryScreen — win state upon logging all 118 Periodic Table elements.
 * Displays all 3 Prestige counters; Continue in Endless Play Mode / Inspect
 * Full Codex / Start New Run.
 */
export function VictoryScreen({
  prestige = { systemsDiscovered: 12, planetsDiscovered: 4, totalResourcesMined: 314 },
}: VictoryScreenProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 p-4 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-success-bg p-2">
        <Sparkles className="h-8 w-8 text-success" />
      </div>
      <h2 className="text-xl font-bold text-foreground">CODEX COMPLETE</h2>
      <StatusBadge tone="active" compact>
        ALL 118 ELEMENTS DISCOVERED
      </StatusBadge>
      <div className="grid w-full gap-2 rounded-lg border border-border bg-muted/30 p-3">
        <div className="flex flex-col items-center">
          <span className="text-[10px] text-muted-foreground">Systems Discovered</span>
          <span className="font-mono text-lg font-bold">{prestige.systemsDiscovered}</span>
        </div>
        <div className="flex flex-col items-center">
          <span className="text-[10px] text-muted-foreground">Planets Discovered</span>
          <span className="font-mono text-lg font-bold">{prestige.planetsDiscovered}</span>
        </div>
        <div className="flex flex-col items-center">
          <span className="text-[10px] text-muted-foreground">Total Resources Mined</span>
          <span className="font-mono text-lg font-bold">{prestige.totalResourcesMined}</span>
        </div>
      </div>
    </div>
  );
}

export interface VictoryActionDockProps {
  onEndlessMode?: () => void;
  onInspectCodex?: () => void;
  onNewRun?: () => void;
  /** Whether the in-memory 'Show WIP Features' toggle is on. Default: false. */
  showWipFeatures?: boolean;
}

/** VictoryActionDock — Endless Mode / Inspect Codex / New Run CTAs for the action dock. */
export function VictoryActionDock({
  onEndlessMode,
  onInspectCodex,
  onNewRun,
  showWipFeatures = false,
}: VictoryActionDockProps) {
  return (
    <ActionDockGrid>
      <NewRunConfirm variant="destructive" className="min-h-[48px] w-full" onConfirm={onNewRun} />
      {showWipFeatures ? (
        <ActionButton variant="secondary" className="min-h-[48px] w-full" onClick={onInspectCodex}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Inspect Full Codex
          <StatusBadge tone="alert" compact className="ml-2">
            WIP
          </StatusBadge>
        </ActionButton>
      ) : null}
      <ActionButton variant="default" className="min-h-[48px] w-full" onClick={onEndlessMode}>
        Continue in Endless Play Mode
      </ActionButton>
    </ActionDockGrid>
  );
}
