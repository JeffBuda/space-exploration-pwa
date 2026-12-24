import { useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { InputControls } from '@/components/elements/InputControlsNamespace';
import { HackBotStatusBadge } from '@/components/layout/drawer/HackedBotsTab';
import { validateHackBotScript } from '@/engine/hackBotExecutor';
import type { HackBotRecord } from '@/engine/hackBotTypes';

export interface HackBotEditorScreenProps {
  bot: HackBotRecord;
  onArmScript: (botId: string, source: string, isRestoredDefault: boolean) => void;
  onCopySourceToNote: (botId: string, currentEditorSource: string) => void;
  onClose: () => void;
}

/**
 * The full-editable script buffer for one hacked bot. The buffer is local until Arm / Commit, and
 * only a script that validates reaches `onArmScript`. Restore Default fills the buffer but arms nothing.
 */
export function HackBotEditorScreen({
  bot,
  onArmScript,
  onCopySourceToNote,
  onClose,
}: HackBotEditorScreenProps) {
  const [buffer, setBuffer] = useState(bot.armedScriptSource);
  const [isRestoredDefault, setIsRestoredDefault] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const edit = (source: string) => {
    setBuffer(source);
    setIsRestoredDefault(false);
    setError(null);
  };

  const restoreDefault = () => {
    setBuffer(bot.defaultScriptSource);
    setIsRestoredDefault(true);
    setError(null);
  };

  const arm = () => {
    const check = validateHackBotScript(buffer, bot.dummyAccountLabel);
    if (!check.ok) {
      setError(check.reason);
      return;
    }
    onArmScript(bot.id, buffer, isRestoredDefault);
  };

  return (
    <section className="space-y-3 p-2" aria-label={`Editor for ${bot.name}`} data-testid="hack-bot-editor">
      <header className="flex items-center justify-between gap-2">
        <span className="truncate font-medium">{bot.name}</span>
        <div className="flex items-center gap-2">
          <HackBotStatusBadge status={bot.status} />
          <ActionButton variant="ghost" onClick={onClose}>
            Close
          </ActionButton>
        </div>
      </header>
      <InputControls.TextArea
        ariaLabel="Bot script"
        textareaClassName="font-mono text-xs"
        rows={16}
        textareaProps={{ spellCheck: false, autoCapitalize: 'none', autoCorrect: 'off' }}
        value={buffer}
        onChange={edit}
      />
      <div className="flex flex-wrap gap-2">
        <ActionButton onClick={arm}>Arm / Commit</ActionButton>
        <ActionButton variant="outline" onClick={() => onCopySourceToNote(bot.id, buffer)}>
          Copy Source to Note
        </ActionButton>
        <ActionButton variant="secondary" onClick={restoreDefault}>
          Restore Default Script
        </ActionButton>
      </div>
      {error === null ? null : (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
