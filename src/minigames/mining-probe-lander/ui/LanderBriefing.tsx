import { MinigameBriefing } from '@/minigames/host/Briefing';
import type { LanderConfig } from '../types';
import { toMetersPerSecond } from './landerView';

export interface LanderBriefingProps {
  config: LanderConfig;
  onLaunch: () => void;
}

/** Overlay before launch: the limits, the controls, and the Start Landing button. */
export function LanderBriefing({ config, onLaunch }: LanderBriefingProps) {
  return (
    <MinigameBriefing startLabel="Start Landing" onStart={onLaunch}>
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
    </MinigameBriefing>
  );
}
