import { StatusBadge } from '@/components/elements/StatusBadge';
import { NewRunConfirm } from '@/components/game/NewRunConfirm';
import { ActionButton } from '@/components/elements/ActionButton';
import { ActionDockGrid } from '@/components/elements/ActionDockGrid';
import { Sparkles, ArrowLeft, Skull } from 'lucide-react';
import type { EndGameOutcomeKind } from '@/engine/gameStateMachine.types';

import type { EndGameSummary } from '@/lib/endGameSummary';

export interface EndGameScreenProps {
  readonly outcome: EndGameOutcomeKind;
  readonly headline: string;
  readonly narrative: string;
  readonly summary: EndGameSummary;
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-label text-muted-foreground">{label}</span>
      <span className="font-mono text-sm font-bold text-foreground">{value}</span>
    </div>
  );
}

/**
 * EndGameScreen — the unified run-over summary (Codex victory or bankruptcy),
 * styled as one self-contained card that reads cleanly in a screenshot.
 */
export function EndGameScreen({ outcome, headline, narrative, summary }: EndGameScreenProps) {
  const victory = outcome === 'CODEX_VICTORY';
  return (
    <div className="flex flex-col items-center justify-center gap-4 p-4 text-center">
      <div
        className={`flex h-16 w-16 items-center justify-center rounded-full p-2 ${victory ? 'bg-success-bg' : 'bg-destructive/10'}`}
      >
        {victory ? (
          <Sparkles className="h-8 w-8 text-success" />
        ) : (
          <Skull className="h-8 w-8 text-destructive" />
        )}
      </div>
      <h2 className="text-xl font-bold text-foreground">{headline.toUpperCase()}</h2>
      <StatusBadge tone={victory ? 'success' : 'danger'} compact>
        {victory ? 'ALL 118 ELEMENTS DISCOVERED' : 'SHIP REPOSSESSED'}
      </StatusBadge>
      <p className="max-w-sm text-sm text-muted-foreground">{narrative}</p>
      <div className="grid w-full max-w-sm gap-2 rounded-lg border border-border bg-muted/30 p-3">
        <SummaryRow label="Seed" value={summary.seed} />
        <SummaryRow label="Elements Discovered" value={`${summary.discoveredCount} / 118`} />
        <SummaryRow label="Systems Visited" value={String(summary.systemsVisited)} />
        <SummaryRow label="Bodies Landed On" value={String(summary.bodiesLanded)} />
        <SummaryRow label="Contracts Fulfilled" value={String(summary.contractsCompleted)} />
        <SummaryRow
          label="Total Credits Earned"
          value={`${summary.totalCreditsEarned.toLocaleString()} CR`}
        />
        <SummaryRow label="Time Played" value={summary.durationLabel} />
      </div>
    </div>
  );
}

export interface EndGameActionDockProps {
  readonly outcome: EndGameOutcomeKind;
  readonly onEndlessMode?: () => void;
  readonly onInspectCodex?: () => void;
  readonly onNewRun?: () => void;
  readonly showWipFeatures?: boolean;
}

/** EndGameActionDock — Endless Mode (victory only) / Inspect Codex / New Run CTAs. */
export function EndGameActionDock({
  outcome,
  onEndlessMode,
  onInspectCodex,
  onNewRun,
  showWipFeatures = false,
}: EndGameActionDockProps) {
  const victory = outcome === 'CODEX_VICTORY';
  return (
    <ActionDockGrid>
      <NewRunConfirm variant="destructive" className="min-h-[48px] w-full" onConfirm={onNewRun} />
      {victory && showWipFeatures ? (
        <ActionButton variant="secondary" className="min-h-[48px] w-full" onClick={onInspectCodex}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Inspect Full Codex
          <StatusBadge tone="caution" compact className="ml-2">
            WIP
          </StatusBadge>
        </ActionButton>
      ) : null}
      {victory ? (
        <ActionButton variant="default" className="min-h-[48px] w-full" onClick={onEndlessMode}>
          Continue in Endless Play Mode
        </ActionButton>
      ) : null}
    </ActionDockGrid>
  );
}
