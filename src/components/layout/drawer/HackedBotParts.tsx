import { ActionButton } from '@/components/elements/ActionButton';
import { InputControls } from '@/components/elements/InputControlsNamespace';
import { StatusBadge } from '@/components/elements/StatusBadge';
import type { HackBotSettlement, LocatedHackBot } from '@/engine/hackBot.types';
import { HACK_SETTLEMENT_LABELS, hackBotHoldText, hackBotWhereText } from '@/lib/hackBotView';
import { HackBotStatusBadge } from './HackBotStatusBadge';

const SETTLEMENT_OPTIONS = (Object.keys(HACK_SETTLEMENT_LABELS) as HackBotSettlement[]).map(
  (value) => ({ value, label: HACK_SETTLEMENT_LABELS[value] })
);

/** The status pill, the fault's script line when it has one, and where the bot is and what it carries. */
export function BotStatusLine({
  bot,
  placeLabel,
}: {
  bot: LocatedHackBot;
  placeLabel: (nodeId: string) => string;
}) {
  const line = bot.status === 'FAULT' ? (bot.lastFaultDump?.line ?? 0) : 0;
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <HackBotStatusBadge status={bot.status} />
      {line > 0 ? <StatusBadge tone="danger" compact>{`Line ${String(line)}`}</StatusBadge> : null}
      <span>{hackBotWhereText(bot, placeLabel)}</span>
      <span>{hackBotHoldText(bot)}</span>
      <span>{`${String(bot.earnedCredits ?? 0)} CR earned`}</span>
    </div>
  );
}

/** Why the bot stopped, in the words the game or the script gave. */
export function BotFaultText({ bot }: { bot: LocatedHackBot }) {
  if (bot.status !== 'FAULT' || bot.lastFaultDump === undefined) return null;
  return (
    <p data-testid="bot-fault-trace" className="text-xs text-destructive">
      {bot.lastFaultDump.trace}
    </p>
  );
}

/** Where this bot's trades settle: its own account, a profit skim, or the player's account. */
export function SettlementPicker({
  bot,
  onSetSettlement,
}: {
  bot: LocatedHackBot;
  onSetSettlement: (botId: string, settlement: HackBotSettlement) => void;
}) {
  return (
    <InputControls.PillGroup
      ariaLabel={`Settlement for ${bot.name}`}
      value={bot.settlement}
      options={SETTLEMENT_OPTIONS}
      onChange={(next) => {
        const chosen = SETTLEMENT_OPTIONS.find((option) => option.value === next);
        if (chosen !== undefined) onSetSettlement(bot.id, chosen.value);
      }}
    />
  );
}

export interface BotActionsProps {
  bot: LocatedHackBot;
  onOpenEditor: (botId: string) => void;
  onCopySourceToNote: (botId: string) => void;
  onPause: (botId: string) => void;
  onResume: (botId: string) => void;
}

/** Edit, pause or resume, and copy: a faulted bot has nothing to resume until it gets a new script. */
export function BotActions({
  bot,
  onOpenEditor,
  onCopySourceToNote,
  onPause,
  onResume,
}: BotActionsProps) {
  return (
    <div className="flex flex-wrap gap-2">
      <ActionButton onClick={() => onOpenEditor(bot.id)}>Open Editor</ActionButton>
      {bot.status === 'ACTIVE' ? (
        <ActionButton variant="secondary" onClick={() => onPause(bot.id)}>
          Pause
        </ActionButton>
      ) : null}
      {bot.status === 'IDLE' ? (
        <ActionButton variant="secondary" onClick={() => onResume(bot.id)}>
          Resume
        </ActionButton>
      ) : null}
      <ActionButton variant="outline" onClick={() => onCopySourceToNote(bot.id)}>
        Copy Source to Note
      </ActionButton>
    </div>
  );
}
