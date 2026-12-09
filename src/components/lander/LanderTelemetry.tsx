import { LANDER } from '@/minigames/mining-probe-lander/constants';
import type { LanderConfig } from '@/minigames/mining-probe-lander/types';
import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { toMetersPerSecond, type LanderTelemetry as Telemetry } from '@/lib/landerView';
import { cn } from '@/lib/utils';

type Tone = 'ok' | 'caution' | 'danger' | 'plain';

const TONE_TEXT: Record<Tone, string> = {
  ok: 'text-success',
  caution: 'text-warning',
  danger: 'text-foreground',
  plain: 'text-foreground',
};

function verticalTone(vy: number, config: LanderConfig): Tone {
  if (vy > toMetersPerSecond(config.safeMaxVy)) return 'danger';
  return vy > toMetersPerSecond(LANDER.CAUTION_VY) ? 'caution' : 'ok';
}

const TONE_FRAME: Record<Tone, string> = {
  ok: 'border-border bg-background',
  caution: 'border-border bg-background',
  danger: 'border-danger-border bg-danger-bg/30',
  plain: 'border-border bg-background',
};

function Readout({ label, value, tone }: { label: string; value: string; tone: Tone }) {
  return (
    <div className={cn('rounded-lg border px-2 py-1', TONE_FRAME[tone])}>
      <div className="text-label tracking-wider text-muted-foreground uppercase">{label}</div>
      <div className={cn('font-mono text-sm font-bold tabular-nums', TONE_TEXT[tone])}>{value}</div>
    </div>
  );
}

export interface LanderTelemetryProps {
  telemetry: Telemetry;
  config: LanderConfig;
}

/** Live flight readouts: altitude, vertical and horizontal speed, and thrust reserve. */
export function LanderTelemetry({ telemetry, config }: LanderTelemetryProps) {
  const driftTone: Tone =
    Math.abs(telemetry.vx) > toMetersPerSecond(config.safeMaxVx) ? 'caution' : 'plain';
  return (
    <div className="grid w-full grid-cols-4 gap-1.5" data-testid="lander-telemetry">
      <Readout label="Altitude" value={`${String(telemetry.altitude)} m`} tone="plain" />
      <Readout
        label="V-Speed"
        value={`${telemetry.vy.toFixed(1)} m/s`}
        tone={verticalTone(telemetry.vy, config)}
      />
      <Readout label="H-Speed" value={`${telemetry.vx.toFixed(1)} m/s`} tone={driftTone} />
      <div className="rounded-lg border border-border bg-background px-2 py-1">
        <ProgressMeter label="Fuel" value={telemetry.fuel} showValue ariaLabel="Thrust reserve" />
      </div>
    </div>
  );
}
