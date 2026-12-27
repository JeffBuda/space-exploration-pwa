import { StatusBadge, type StatusTone } from '@/components/elements/StatusBadge';
import type { ProbeLogLevel } from '@/engine/probe.types';

const TONE: Readonly<Record<ProbeLogLevel, StatusTone>> = {
  info: 'neutral',
  warn: 'caution',
  error: 'danger',
};

/** A probe log line's severity. */
export function ProbeLogLevelBadge({ level }: { level: ProbeLogLevel }) {
  return (
    <StatusBadge tone={TONE[level]} compact className="h-5 text-label font-bold uppercase">
      {level}
    </StatusBadge>
  );
}
