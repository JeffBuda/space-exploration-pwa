import { AlertTriangle, Dices } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { SIGNAL_JAMMER } from '@/minigames/signal-jammer/constants';
import {
  SignalJammerScreen,
  type SignalJammerScreenProps,
} from '@/minigames/signal-jammer/ui/SignalJammerScreen';

const HEADLINE = 'Pirate Interception!';

export interface PirateScreenProps extends SignalJammerScreenProps {
  /** What losing costs, worded up front (the app view-model computes it from the hold). */
  stakes: string;
}

/**
 * PirateScreen — standard PIRATE_ENCOUNTER gameplay screen: the Signal Jammer mini-game in
 * the scrollable middle, with the d100 skip in the action dock. The TopHudBar and
 * BottomDrawer stay visible.
 */
export function PirateScreen({ stakes, ...jammer }: PirateScreenProps) {
  return (
    <div
      data-testid="pirate-ambush-overlay"
      className="flex flex-col items-center justify-start gap-4 p-4"
    >
      <div className="flex w-full max-w-[360px] items-center gap-2">
        <AlertTriangle className="h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
        <div>
          <div className="text-sm font-bold">{HEADLINE}</div>
          <div className="text-label text-muted-foreground">
            Jam their signal in {SIGNAL_JAMMER.DURATION_SECONDS} seconds, or risk the d100 roll.
          </div>
        </div>
      </div>
      <div className="flex w-full max-w-[360px] items-center gap-2 rounded-lg border border-danger-border bg-danger-bg p-3">
        <StatusBadge tone="danger" compact>
          At stake
        </StatusBadge>
        <p className="text-sm font-semibold text-danger">{stakes}</p>
      </div>
      <SignalJammerScreen {...jammer} />
    </div>
  );
}

export interface PirateScreenActionDockProps {
  /** Fired when the player takes the d100 skip (the shell dispatches MINIGAME_ASSIST). */
  onAcceptD100Roll: () => void;
}

/**
 * PirateScreenActionDock — the ambush's skip: a seeded d100 roll that evades at the
 * threshold or higher and loses the toll below it. The roll is revealed after it is taken.
 */
export function PirateScreenActionDock({ onAcceptD100Roll }: PirateScreenActionDockProps) {
  return (
    <div className="flex w-full flex-col gap-2">
      <ActionButton variant="secondary" className="w-full" onClick={onAcceptD100Roll}>
        <Dices className="mr-2 h-4 w-4 shrink-0" />
        Roll d100 instead ({SIGNAL_JAMMER.D100_SUCCESS_THRESHOLD}+ evades)
      </ActionButton>
    </div>
  );
}
