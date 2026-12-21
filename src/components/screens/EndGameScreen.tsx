import { StatusBadge } from '@/components/elements/StatusBadge';
import { NewRunConfirm } from '@/components/game/NewRunConfirm';
import { ActionButton } from '@/components/elements/ActionButton';
import { ActionDockGrid } from '@/components/elements/ActionDockGrid';
import { Sparkles, ArrowLeft, Skull } from 'lucide-react';
import type { EndGameOutcomeKind } from '@/engine/gameStateMachine.types';

import { formatCredits } from '@/lib/game';
import { formatWholeNumber } from '@/lib/formatNumber';
import type { EndGameSummary } from '@/lib/endGameSummary';
import { EndGamePeriodicTable } from './EndGamePeriodicTable';

export interface EndGameScreenProps {
  readonly outcome: EndGameOutcomeKind;
  readonly headline: string;
  readonly narrative: string;
  readonly summary: EndGameSummary;
}

function DebugModeNotice() {
  return (
    <StatusBadge tone="caution" compact>
      DEBUG MODE ENABLED: debug commands were used this run
    </StatusBadge>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-label text-muted-foreground">{label}</span>
      <span className="font-mono text-sm font-bold text-foreground">{value}</span>
    </div>
  );
}

function OutcomeEmblem({ victory }: { victory: boolean }) {
  return (
    <div
      className={`flex h-24 w-24 items-center justify-center rounded-full p-2 ${victory ? 'bg-success-bg' : 'bg-destructive/10'}`}
    >
      {victory ? (
        <Sparkles className="h-14 w-14 text-success" />
      ) : (
        <Skull className="h-14 w-14 text-destructive" />
      )}
    </div>
  );
}

/**
 * EndGameScreen — the unified run-over summary (Codex victory or bankruptcy),
 * styled as one self-contained card that reads cleanly in a screenshot,
 * periodic-table discovery map included. The seed sits last so the headline
 * numbers lead.
 */
export function EndGameScreen({ outcome, headline, narrative, summary }: EndGameScreenProps) {
  const victory = outcome === 'CODEX_VICTORY';
  return (
    <div className="flex flex-col items-center justify-center gap-5 p-6 text-center">
      <OutcomeEmblem victory={victory} />
      <h2 className="text-2xl font-bold text-foreground">{headline.toUpperCase()}</h2>
      <StatusBadge tone={victory ? 'success' : 'danger'} compact>
        {victory ? 'ALL 118 ELEMENTS DISCOVERED' : 'SHIP REPOSSESSED'}
      </StatusBadge>
      {summary.debugCommandUsed ? <DebugModeNotice /> : null}
      {summary.pybotAssisted ? (
        <StatusBadge tone="action" compact data-testid="automated-run-badge">
          Automated
        </StatusBadge>
      ) : null}
      <p className="max-w-sm text-sm text-muted-foreground">{narrative}</p>
      <div className="grid w-full max-w-md gap-2.5 rounded-lg border border-border bg-muted/30 p-4 text-left">
        <SummaryRow
          label="Elements Discovered"
          value={`${formatWholeNumber(summary.discoveredCount)} / 118`}
        />
        <SummaryRow label="Systems Visited" value={formatWholeNumber(summary.systemsVisited)} />
        <SummaryRow label="Bodies Landed On" value={formatWholeNumber(summary.bodiesLanded)} />
        <SummaryRow
          label="Contracts Fulfilled"
          value={formatWholeNumber(summary.contractsCompleted)}
        />
        <SummaryRow
          label="Total Credits Earned"
          value={`${formatCredits(summary.totalCreditsEarned)} CR`}
        />
        <SummaryRow
          label="Total Borrowed (Bank Loans)"
          value={`${formatCredits(summary.totalLoanBorrowedCredits)} CR`}
        />
        <SummaryRow label="Time Played" value={summary.durationLabel} />
        <SummaryRow label="Seed" value={summary.seed} />
      </div>
      <EndGamePeriodicTable discoveredElementIds={summary.discoveredElementIds} />
    </div>
  );
}

export interface EndGameActionDockProps {
  readonly outcome: EndGameOutcomeKind;
  readonly onEndlessMode?: () => void;
  readonly onInspectCodex?: () => void;
  readonly onNewRun?: () => void;
  readonly showWipFeatures?: boolean;
  /** Current run seed, offered as Copy in the Start New Run confirmation. */
  readonly seed?: string;
}

/** EndGameActionDock — Endless Mode (victory only) / Inspect Codex / New Run CTAs. */
export function EndGameActionDock({
  outcome,
  onEndlessMode,
  onInspectCodex,
  onNewRun,
  showWipFeatures = false,
  seed,
}: EndGameActionDockProps) {
  const victory = outcome === 'CODEX_VICTORY';
  return (
    <ActionDockGrid>
      <NewRunConfirm
        variant="destructive"
        className="min-h-[48px] w-full"
        onConfirm={onNewRun}
        seed={seed}
      />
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
