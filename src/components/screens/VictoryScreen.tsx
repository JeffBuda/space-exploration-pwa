import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { Sparkles } from 'lucide-react';

export interface PrestigeStats {
  systemsDiscovered: number;
  planetsDiscovered: number;
  totalResourcesMined: number;
}

export interface VictoryScreenProps {
  prestige?: PrestigeStats;
  onEndlessMode?: () => void;
  onNewRun?: () => void;
}

/**
 * VictoryScreen — win state upon logging all 118 Periodic Table elements.
 * Displays all 3 Prestige counters; Continue in Endless Play Mode (primary)
 * and Start New Run (secondary) live in the bottom action dock.
 */
export function VictoryScreen({
  prestige = { systemsDiscovered: 12, planetsDiscovered: 4, totalResourcesMined: 314 },
  onEndlessMode,
  onNewRun,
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
      <div
        className="w-full border-t border-border bg-card/95 p-2 pb-1 pt-1"
        data-testid="screen-action-dock"
      >
        <div className="flex w-full flex-col gap-2">
          <ActionButton
            variant="default"
            className="min-h-[48px] w-full min-w-[44px]"
            onClick={onEndlessMode}
          >
            Continue in Endless Play Mode
          </ActionButton>
          {onNewRun && (
            <ActionButton
              variant="secondary"
              className="min-h-[48px] w-full min-w-[44px]"
              onClick={onNewRun}
            >
              Start New Run
            </ActionButton>
          )}
        </div>
      </div>
    </div>
  );
}
