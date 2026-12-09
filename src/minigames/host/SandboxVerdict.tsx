import { StatusBadge } from '@/components/elements/StatusBadge';
import type { AssistRoll, MinigameVerdict } from '@/engine/minigames/minigame.types';

/** How a sandbox run ended, as the panel under the game shows it. */
export type SandboxOutcome =
  | { readonly kind: 'judged'; readonly verdict: MinigameVerdict; readonly oracle: boolean }
  | { readonly kind: 'assist'; readonly roll: AssistRoll }
  | { readonly kind: 'abandoned' };

interface Summary {
  readonly won: boolean;
  readonly label: string;
  readonly detail: string;
}

function summaryOf(outcome: SandboxOutcome): Summary {
  if (outcome.kind === 'abandoned') {
    return { won: false, label: 'Called off', detail: 'The run was abandoned.' };
  }
  if (outcome.kind === 'assist') {
    const { roll, threshold, succeeded } = outcome.roll;
    return {
      won: succeeded,
      label: succeeded ? 'Won' : 'Lost',
      detail: `d100 roll ${String(roll)} against a target of ${String(threshold)}.`,
    };
  }
  const { verdict, oracle } = outcome;
  const source = oracle ? 'Oracle log' : 'Your log';
  return {
    won: verdict.won,
    label: verdict.won ? 'Won' : 'Lost',
    detail: `${source}, judged as the reducer judges it: ${verdict.finalMode} after ${String(verdict.steps)} steps.`,
  };
}

/** The verdict panel of the sandbox. */
export function SandboxVerdict({ outcome }: { readonly outcome: SandboxOutcome }) {
  const { won, label, detail } = summaryOf(outcome);
  return (
    <div role="status" data-testid="sandbox-verdict" className="flex flex-col gap-1 p-3">
      <StatusBadge tone={won ? 'success' : 'danger'}>{label}</StatusBadge>
      <p className="text-sm text-muted-foreground">{detail}</p>
    </div>
  );
}
