import { useState } from 'react';
import { HackBotEditorScreen } from '@/components/screens/HackBotEditorScreen';
import type { HackBotSettlement, LocatedHackBot } from '@/engine/hackBot.types';
import type { HackBotScriptChecker } from '@/lib/pybotFreighterCheck';
import { HackedBotsTab } from './HackedBotsTab';

export interface HackedBotsPanelProps {
  bots: readonly LocatedHackBot[];
  placeLabel: (nodeId: string) => string;
  checkScript: HackBotScriptChecker;
  onArmScript: (botId: string, source: string, isRestoredDefault: boolean) => void;
  onCopyToNote: (botId: string, currentEditorSource: string) => void;
  onSetSettlement: (botId: string, settlement: HackBotSettlement) => void;
  onPause: (botId: string) => void;
  onResume: (botId: string) => void;
  /** The open editor when the caller owns it (so another screen can open one); absent: the panel keeps its own. */
  editingId?: string | null;
  onEditingIdChange?: (botId: string | null) => void;
}

/** Comms ▸ Hacked Bots: the list of bots, with the editor open for the one the player picked. */
export function HackedBotsPanel({
  bots,
  placeLabel,
  checkScript,
  onArmScript,
  onCopyToNote,
  onSetSettlement,
  onPause,
  onResume,
  editingId: controlledId,
  onEditingIdChange,
}: HackedBotsPanelProps) {
  const [ownId, setOwnId] = useState<string | null>(null);
  const editingId = controlledId === undefined ? ownId : controlledId;
  const setEditingId = onEditingIdChange ?? setOwnId;
  const editing = bots.find((bot) => bot.id === editingId);

  if (editing !== undefined) {
    return (
      <HackBotEditorScreen
        bot={editing}
        checkScript={checkScript}
        onArmScript={onArmScript}
        onCopySourceToNote={onCopyToNote}
        onClose={() => setEditingId(null)}
      />
    );
  }
  return (
    <HackedBotsTab
      bots={bots}
      placeLabel={placeLabel}
      onSetSettlement={onSetSettlement}
      onPause={onPause}
      onResume={onResume}
      onOpenEditor={setEditingId}
      onCopySourceToNote={(botId) => {
        const bot = bots.find((candidate) => candidate.id === botId);
        if (bot !== undefined) onCopyToNote(botId, bot.armedScriptSource);
      }}
    />
  );
}
