import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import type { LanderSimState } from '@/minigames/mining-probe-lander/types';
import { landerModeText, toMetersPerSecond } from '@/lib/landerView';

export interface LanderOutcomeProps {
  state: LanderSimState;
  onContinue: () => void;
}

/** Overlay shown once the probe has touched down or crashed; Continue submits the flight. */
export function LanderOutcome({ state, onContinue }: LanderOutcomeProps) {
  const landed = state.mode === 'LANDED';
  return (
    <div
      role="status"
      className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/80 p-4 text-center backdrop-blur-sm"
    >
      <StatusBadge tone={landed ? 'success' : 'danger'}>
        {landed ? 'Probe anchored' : 'Signal lost'}
      </StatusBadge>
      <p className="max-w-xs text-sm text-foreground">{landerModeText(state.mode)}</p>
      <p className="font-mono text-xs text-muted-foreground tabular-nums">
        Touchdown {toMetersPerSecond(state.vy).toFixed(1)} m/s down ·{' '}
        {Math.abs(toMetersPerSecond(state.vx)).toFixed(1)} m/s drift
      </p>
      <ActionButton onClick={onContinue}>Continue</ActionButton>
    </div>
  );
}
