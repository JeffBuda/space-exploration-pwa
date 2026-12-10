import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { PASSWORD_HAXR } from '../constants';
import type { ClockBadge } from './haxrView';

export interface HaxrTelemetryProps {
  readonly badge: ClockBadge;
  readonly timePercent: number;
  readonly cracked: number;
  readonly crackedPercent: number;
}

/** The title, the time to live and the two meters: time left and slots cracked. */
export function HaxrTelemetry({ badge, timePercent, cracked, crackedPercent }: HaxrTelemetryProps) {
  return (
    <header className="space-y-2.5 rounded-xl border border-border bg-card p-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-label font-semibold tracking-widest text-muted-foreground uppercase">
            2FA brute force
          </p>
          <h2 className="text-base font-bold text-foreground">Password Haxr</h2>
        </div>
        <StatusBadge tone={badge.tone} aria-label="Cipher time to live">
          {badge.text}
        </StatusBadge>
      </div>
      <ProgressMeter label="Cipher time left" value={timePercent} showValue />
      <ProgressMeter
        label={`Slots cracked (${cracked}/${PASSWORD_HAXR.CODE_LENGTH})`}
        value={crackedPercent}
        showValue
      />
    </header>
  );
}
