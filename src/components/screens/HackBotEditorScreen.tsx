import { useRef, useState, type SyntheticEvent } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { InputControls } from '@/components/elements/InputControlsNamespace';
import { HackBotStatusBadge } from '@/components/layout/drawer/HackedBotsTab';
import type { LocatedHackBot } from '@/engine/hackBot.types';
import type { HackBotPreset } from '@/lib/hackBotPresets';
import type { HackBotScriptChecker } from '@/lib/hackBotScriptCheck';
import { HackBotGuidePanel } from './HackBotGuidePanel';

interface CaretRange {
  readonly start: number;
  readonly end: number;
}

export interface HackBotEditorScreenProps {
  bot: LocatedHackBot;
  checkScript: HackBotScriptChecker;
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
  checkScript,
  onArmScript,
  onCopySourceToNote,
  onClose,
}: HackBotEditorScreenProps) {
  const [buffer, setBuffer] = useState(bot.armedScriptSource);
  const [isRestoredDefault, setIsRestoredDefault] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const caret = useRef<CaretRange>({
    start: bot.armedScriptSource.length,
    end: bot.armedScriptSource.length,
  });

  const edit = (source: string) => {
    setBuffer(source);
    setIsRestoredDefault(false);
    setError(null);
  };

  const rememberCaret = (event: SyntheticEvent<HTMLTextAreaElement>) => {
    const { selectionStart, selectionEnd } = event.currentTarget;
    caret.current = { start: selectionStart, end: selectionEnd };
  };

  /** Inserts after the caret or selection, deleting nothing, then moves the caret past the snippet. */
  const injectPreset = (preset: HackBotPreset) => {
    const at = Math.min(caret.current.end, buffer.length);
    caret.current = { start: at + preset.code.length, end: at + preset.code.length };
    edit(buffer.slice(0, at) + preset.code + buffer.slice(at));
  };

  const restoreDefault = () => {
    setBuffer(bot.defaultScriptSource);
    setIsRestoredDefault(true);
    setError(null);
  };

  const arm = () => {
    const problem = checkScript(buffer, bot.dummyAccountLabel);
    if (problem !== null) {
      setError(problem);
      return;
    }
    onArmScript(bot.id, buffer, isRestoredDefault);
  };

  return (
    <section
      className="space-y-3 p-2"
      aria-label={`Editor for ${bot.name}`}
      data-testid="hack-bot-editor"
    >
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
        textareaProps={{
          spellCheck: false,
          autoCapitalize: 'none',
          autoCorrect: 'off',
          onSelect: rememberCaret,
        }}
        value={buffer}
        onChange={edit}
      />
      <HackBotGuidePanel onInject={injectPreset} />
      <div className="flex flex-wrap gap-2">
        <ActionButton onClick={arm}>Arm / Commit</ActionButton>
        <ActionButton variant="outline" onClick={() => onCopySourceToNote(bot.id, buffer)}>
          Copy Source to Note
        </ActionButton>
        <ActionButton variant="secondary" onClick={restoreDefault}>
          Restore Default Script
        </ActionButton>
      </div>
      {error === null ? null : <p className="text-sm text-destructive">{error}</p>}
    </section>
  );
}
