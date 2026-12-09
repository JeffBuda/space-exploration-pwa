import { ActionButton } from '@/components/elements/ActionButton';
import type { LanderConfig } from '@/minigames/mining-probe-lander/types';
import { toMetersPerSecond } from '@/lib/landerView';

export interface LanderBriefingProps {
  config: LanderConfig;
  onLaunch: () => void;
}

/** Overlay before launch: the limits, the controls, and the Start Landing button. */
export function LanderBriefing({ config, onLaunch }: LanderBriefingProps) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/80 p-4 text-center backdrop-blur-sm">
      <p className="max-w-xs text-sm text-foreground">
        Steer onto a flat green pad and keep touchdown at or under{' '}
        <span className="font-mono text-success">
          {toMetersPerSecond(config.safeMaxVy).toFixed(0)} m/s
        </span>{' '}
        down and{' '}
        <span className="font-mono text-foreground">
          {toMetersPerSecond(config.safeMaxVx).toFixed(0)} m/s
        </span>{' '}
        drift.
      </p>
      <p className="text-xs text-muted-foreground">
        Keyboard: W / ↑ main thrust · A/D or ←/→ lateral. Touch: hold the thruster pads.
      </p>
      <ActionButton onClick={onLaunch}>Start Landing</ActionButton>
    </div>
  );
}
