import { useState } from 'react';
import { HackBotEditorScreen } from '@/components/screens/HackBotEditorScreen';
import type { LocatedHackBot } from '@/engine/hackBot.types';
import type { HackBotScriptChecker } from '@/lib/hackBotScriptCheck';
import { HackedBotsTab } from './HackedBotsTab';

export interface HackedBotsPanelProps {
  bots: readonly LocatedHackBot[];
  playerNodeId: string | null;
  checkScript: HackBotScriptChecker;
  onArmScript: (botId: string, source: string, isRestoredDefault: boolean) => void;
  onCopyToNote: (botId: string, currentEditorSource: string) => void;
}

/** Comms ▸ Hacked Bots: the list of bots, with the editor open for the one the player picked. */
export function HackedBotsPanel({
  bots,
  playerNodeId,
  checkScript,
  onArmScript,
  onCopyToNote,
}: HackedBotsPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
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
      playerNodeId={playerNodeId}
      onOpenEditor={setEditingId}
      onCopySourceToNote={(botId) => {
        const bot = bots.find((candidate) => candidate.id === botId);
        if (bot !== undefined) onCopyToNote(botId, bot.armedScriptSource);
      }}
    />
  );
}
