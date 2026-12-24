import { StatusBadge, type StatusTone } from '@/components/elements/StatusBadge';
import type { HackBotStatus } from '@/engine/hackBot.types';

const STATUS_TONE: Record<HackBotStatus, StatusTone> = {
  ACTIVE: 'success',
  IDLE: 'neutral',
  FAULT: 'danger',
};

/** The status pill shared by the Hacked Bots list and the script editor. */
export function HackBotStatusBadge({ status }: { status: HackBotStatus }) {
  return (
    <StatusBadge tone={STATUS_TONE[status]} compact>
      {status}
    </StatusBadge>
  );
}
