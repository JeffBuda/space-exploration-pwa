import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge, type StatusTone } from '@/components/elements/StatusBadge';
import type { HackBotStatus, LocatedHackBot } from '@/engine/hackBot.types';

export interface HackedBotsTabProps {
  bots: readonly LocatedHackBot[];
  /** The node the ship is docked at, or `null` while it is in transit. */
  playerNodeId: string | null;
  onOpenEditor: (botId: string) => void;
  onCopySourceToNote: (botId: string) => void;
}

const STATUS_TONE: Record<HackBotStatus, StatusTone> = {
  ACTIVE: 'success',
  IDLE: 'neutral',
  FAULT: 'danger',
};

/** The status pill shared by the Hacked Bots list and the node encounter banner. */
export function HackBotStatusBadge({ status }: { status: HackBotStatus }) {
  return (
    <StatusBadge tone={STATUS_TONE[status]} compact>
      {status}
    </StatusBadge>
  );
}

/** Comms ▸ Hacked Bots: every bot the player has taken over, as a derived view of `bots`. */
export function HackedBotsTab({
  bots,
  playerNodeId,
  onOpenEditor,
  onCopySourceToNote,
}: HackedBotsTabProps) {
  const hacked = bots.filter((bot) => bot.hijacked);
  return (
    <div className="space-y-3 p-2" data-testid="hacked-bots-tab">
      {hacked.length === 0 ? (
        <p className="p-3 text-sm text-muted-foreground">
          No Hacked Bots yet. Breach a freighter at a node you share with it.
        </p>
      ) : (
        <ul className="space-y-2" aria-label="Hacked Bots">
          {hacked.map((bot) => (
            <li key={bot.id}>
              <HackedBotRow
                bot={bot}
                colocated={bot.locationNodeId !== null && bot.locationNodeId === playerNodeId}
                onOpenEditor={onOpenEditor}
                onCopySourceToNote={onCopySourceToNote}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

interface HackedBotRowProps {
  bot: LocatedHackBot;
  colocated: boolean;
  onOpenEditor: (botId: string) => void;
  onCopySourceToNote: (botId: string) => void;
}

function HackedBotRow({ bot, colocated, onOpenEditor, onCopySourceToNote }: HackedBotRowProps) {
  return (
    <div className="space-y-2 rounded-md border border-border p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-medium">{bot.name}</span>
        <StatusBadge tone="neutral" compact>
          {bot.archetype}
        </StatusBadge>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <HackBotStatusBadge status={bot.status} />
        <span>{bot.locationNodeId === null ? 'In transit' : `Node ${bot.locationNodeId}`}</span>
        {bot.status === 'FAULT' && bot.lastFaultDump ? (
          <span>{`Line ${bot.lastFaultDump.line}`}</span>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">
        <ActionButton disabled={!colocated} onClick={() => onOpenEditor(bot.id)}>
          {colocated ? 'Open Editor' : 'At another node'}
        </ActionButton>
        <ActionButton variant="outline" onClick={() => onCopySourceToNote(bot.id)}>
          Copy Source to Note
        </ActionButton>
      </div>
    </div>
  );
}
