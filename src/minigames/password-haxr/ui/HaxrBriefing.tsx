import { MinigameBriefing } from '@/minigames/host/Briefing';
import { PASSWORD_HAXR } from '../constants';
import type { HaxrConfig } from '../types';

export interface HaxrBriefingProps {
  readonly config: HaxrConfig;
  readonly onStart: () => void;
}

/** Overlay before the clock starts: the rules, the controls and the Start Breach button. */
export function HaxrBriefing({ config, onStart }: HaxrBriefingProps) {
  return (
    <MinigameBriefing startLabel="Start Breach" onStart={onStart}>
      <p className="max-w-xs text-sm text-foreground" data-ux-critical>
        You forgot your ship&apos;s power-up password, so the launch hatch is locked. Hack your own
        password to get going — fail, and you stay docked.
      </p>
      <p className="max-w-xs text-sm text-foreground">
        Crack the {PASSWORD_HAXR.CODE_LENGTH}-letter cipher one slot at a time, left to right, in{' '}
        <span className="font-mono text-warning">{config.timeLimitSeconds} s</span>. A hit locks the
        slot. A miss rules that letter out for the slot.
      </p>
      <p className="text-xs text-muted-foreground">
        Keyboard: type A to Z. Touch: tap a key. The d100 roll below skips the game.
      </p>
    </MinigameBriefing>
  );
}
