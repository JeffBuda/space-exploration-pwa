import { StatusBadge } from '@/components/elements/StatusBadge';
import type { HackBotSettlement, LocatedHackBot } from '@/engine/hackBot.types';
import {
  BotActions,
  BotFaultText,
  BotStatusLine,
  SettlementPicker,
  type BotActionsProps,
} from './HackedBotParts';

export { HackBotStatusBadge } from './HackBotStatusBadge';

export interface HackedBotsTabProps {
  bots: readonly LocatedHackBot[];
  /** A port's name for the player: the real name once mapped, otherwise a phrase that names nothing. */
  placeLabel: (nodeId: string) => string;
  onOpenEditor: (botId: string) => void;
  onCopySourceToNote: (botId: string) => void;
  onSetSettlement: (botId: string, settlement: HackBotSettlement) => void;
  onPause: (botId: string) => void;
  onResume: (botId: string) => void;
}

/** Comms ▸ Hacked Bots: every bot the player has taken over, as a derived view of `bots`. */
export function HackedBotsTab({
  bots,
  placeLabel,
  onSetSettlement,
  ...actions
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
                placeLabel={placeLabel}
                onSetSettlement={onSetSettlement}
                {...actions}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

type HackedBotRowProps = Omit<BotActionsProps, 'bot'> & {
  bot: LocatedHackBot;
  placeLabel: (nodeId: string) => string;
  onSetSettlement: (botId: string, settlement: HackBotSettlement) => void;
};

function HackedBotRow({ bot, placeLabel, onSetSettlement, ...actions }: HackedBotRowProps) {
  return (
    <div className="space-y-2 rounded-md border border-border p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-medium">{bot.name}</span>
        <StatusBadge tone="neutral" compact>
          {bot.archetype}
        </StatusBadge>
      </div>
      <BotStatusLine bot={bot} placeLabel={placeLabel} />
      <BotFaultText bot={bot} />
      <SettlementPicker bot={bot} onSetSettlement={onSetSettlement} />
      <BotActions bot={bot} {...actions} />
    </div>
  );
}
