import { AlertTriangle } from 'lucide-react';
import { SIGNAL_JAMMER } from '../constants';
import { SignalJammerScreen, type SignalJammerScreenProps } from './SignalJammerScreen';

const HEADLINE = 'Pirate Interception!';

export type PirateScreenProps = SignalJammerScreenProps;

/**
 * PirateScreen — standard PIRATE_ENCOUNTER gameplay screen: the Signal Jammer mini-game in
 * the scrollable middle, with the d100 skip in the action dock. The TopHudBar and
 * BottomDrawer stay visible.
 */
export function PirateScreen(props: PirateScreenProps) {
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
      <SignalJammerScreen {...props} />
    </div>
  );
}
