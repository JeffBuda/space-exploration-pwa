import { ArrowRight } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge, type StatusTone } from '@/components/elements/StatusBadge';

export interface MinigameResultView {
  /** The game's display title. */
  readonly title: string;
  /** One-line verdict shown in the dock. */
  readonly headline: string;
  readonly tone: StatusTone;
  /** What Continue does, worded for practice and live runs alike. */
  readonly detail: string;
}

export interface MinigameResultDockProps {
  readonly view: MinigameResultView;
  /** Acknowledges the held result; the engine applies it and moves the ship on. */
  readonly onContinue: () => void;
}

/**
 * The dock shown while a finished minigame's result is held: the verdict, what
 * Continue does, and the one tap back to the game. Replaces the assist/abort
 * dock, whose actions are inert while a result is held.
 */
export function MinigameResultDock({ view, onContinue }: MinigameResultDockProps) {
  return (
    <div data-testid="minigame-result-dock" className="flex w-full flex-col gap-2">
      <div className="flex flex-col gap-1">
        <p className="flex items-center gap-2 text-body font-semibold">
          <StatusBadge tone={view.tone} compact>
            Result
          </StatusBadge>
          <span>{view.headline}</span>
        </p>
        <p data-ux-critical className="text-label text-muted-foreground">
          {view.detail}
        </p>
      </div>
      <ActionButton
        variant="default"
        className="min-h-[48px] w-full"
        aria-label={`Continue from ${view.title}`}
        onClick={onContinue}
      >
        Continue
        <ArrowRight aria-hidden="true" className="ml-2 h-4 w-4 shrink-0" />
      </ActionButton>
    </div>
  );
}
