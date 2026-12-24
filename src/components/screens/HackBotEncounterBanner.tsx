import { ActionButton } from '@/components/elements/ActionButton';
import { HackBotStatusBadge } from '@/components/layout/drawer/HackedBotsTab';
import type { HackBotRecord } from '@/engine/hackBot.types';

export interface HackBotEncounterBannerProps {
  /** The freighters docked at the ship's node. The caller filters out freighters on a lane. */
  bots: readonly HackBotRecord[];
  breach: { readonly costCredits: number; readonly affordable: boolean };
  onBreach: (botId: string) => void;
}

/** At a node with a freighter docked, each one is offered a breach. A hacked one points to Comms. */
export function HackBotEncounterBanner({ bots, breach, onBreach }: HackBotEncounterBannerProps) {
  if (bots.length === 0) return null;
  return (
    <div className="space-y-2" data-testid="hack-bot-encounter">
      {bots.map((bot) => (
        <EncounterRow key={bot.id} bot={bot} breach={breach} onBreach={onBreach} />
      ))}
    </div>
  );
}

interface EncounterRowProps {
  bot: HackBotRecord;
  breach: HackBotEncounterBannerProps['breach'];
  onBreach: (botId: string) => void;
}

function EncounterRow({ bot, breach, onBreach }: EncounterRowProps) {
  if (bot.hijacked) {
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-md border border-border p-3">
        <span className="font-medium">{bot.name}</span>
        <HackBotStatusBadge status={bot.status} />
        <span className="text-sm text-muted-foreground">
          Hacked. Edit it in Comms ▸ Hacked Bots.
        </span>
      </div>
    );
  }
  const missed = (bot.breachAttempts ?? 0) > 0;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border border-border p-3">
      <span className="text-sm text-muted-foreground">
        {missed
          ? 'The breach failed. The freighter is still drifting here.'
          : 'A freighter is drifting here.'}
      </span>
      <ActionButton disabled={!breach.affordable} onClick={() => onBreach(bot.id)}>
        {`Hack Bot (${breach.costCredits} cr)`}
      </ActionButton>
    </div>
  );
}
