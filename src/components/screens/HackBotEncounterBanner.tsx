import { ActionButton } from '@/components/elements/ActionButton';
import { HackBotStatusBadge } from '@/components/layout/drawer/HackedBotsTab';
import type { HackBotRecord } from '@/engine/hackBotTypes';

export interface HackBotEncounterBannerProps {
  bots: readonly HackBotRecord[];
  currentNodeId: string;
  inTransit: boolean;
  onStartBreach: (botId: string) => void;
  onOpenEditor: (botId: string) => void;
}

/**
 * Freighters are met only at a node: in transit on a lane there is nothing to show. At a node, each
 * freighter here is offered a breach, or, once hacked, a way into its editor.
 */
export function HackBotEncounterBanner({
  bots,
  currentNodeId,
  inTransit,
  onStartBreach,
  onOpenEditor,
}: HackBotEncounterBannerProps) {
  if (inTransit) return null;
  const here = bots.filter((bot) => bot.currentNodeId === currentNodeId);
  if (here.length === 0) return null;
  return (
    <div className="space-y-2" data-testid="hack-bot-encounter">
      {here.map((bot) => (
        <EncounterRow
          key={bot.id}
          bot={bot}
          onStartBreach={onStartBreach}
          onOpenEditor={onOpenEditor}
        />
      ))}
    </div>
  );
}

interface EncounterRowProps {
  bot: HackBotRecord;
  onStartBreach: (botId: string) => void;
  onOpenEditor: (botId: string) => void;
}

function EncounterRow({ bot, onStartBreach, onOpenEditor }: EncounterRowProps) {
  if (bot.hijacked) {
    return (
      <div role="status" className="flex flex-wrap items-center gap-2 rounded-md border border-border p-3">
        <span className="font-medium">{bot.name}</span>
        <HackBotStatusBadge status={bot.status} />
        <ActionButton onClick={() => onOpenEditor(bot.id)}>Open Hack Bot</ActionButton>
      </div>
    );
  }
  return (
    <div role="status" className="flex flex-wrap items-center gap-2 rounded-md border border-border p-3">
      <span className="text-sm text-muted-foreground">A freighter is drifting here.</span>
      <ActionButton onClick={() => onStartBreach(bot.id)}>Breach Transponder</ActionButton>
    </div>
  );
}
