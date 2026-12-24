import { useState } from 'react';
import { HackBotEditorScreen } from '@/components/screens/HackBotEditorScreen';
import type { HackBotRecord } from '@/engine/hackBotTypes';
import { HackedBotsTab } from './HackedBotsTab';

export interface HackedBotsPanelProps {
  bots: readonly HackBotRecord[];
  playerNodeId: string;
  onArmScript: (botId: string, source: string, isRestoredDefault: boolean) => void;
  onCopyToNote: (botId: string, currentEditorSource: string) => void;
}

/** Comms ▸ Hacked Bots: the list of bots, with the editor open for the one the player picked. */
export function HackedBotsPanel({
  bots,
  playerNodeId,
  onArmScript,
  onCopyToNote,
}: HackedBotsPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = bots.find((bot) => bot.id === editingId);

  if (editing !== undefined) {
    return (
      <HackBotEditorScreen
        bot={editing}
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
