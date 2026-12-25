import { lazy, Suspense, useRef, useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { InputControls } from '@/components/elements/InputControlsNamespace';
import { HackBotStatusBadge } from '@/components/layout/drawer/HackBotStatusBadge';
import type { CodeEditorHandle } from '@/components/layout/drawer/PyBotCodeEditor';
import type { LocatedHackBot } from '@/engine/hackBot.types';
import type { HackBotPreset } from '@/lib/hackBotPresets';
import type { HackBotScriptChecker } from '@/lib/pybotFreighterCheck';
import { HackBotGuidePanel } from './HackBotGuidePanel';

const LazyPyBotCodeEditor = lazy(() => import('@/components/layout/drawer/PyBotCodeEditor'));

const SCRIPT_LABEL = 'Bot script';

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
  const [editorKey, setEditorKey] = useState(0);
  const editor = useRef<CodeEditorHandle | null>(null);

  const edit = (source: string) => {
    setBuffer(source);
    setIsRestoredDefault(false);
    setError(null);
  };

  /** Inserts after the caret or selection; while the editor is still loading, at the end of the script. */
  const injectPreset = (preset: HackBotPreset) => {
    if (editor.current) editor.current.insertAtCaret(preset.code);
    else edit(buffer + preset.code);
  };

  const restoreDefault = () => {
    setBuffer(bot.defaultScriptSource);
    setEditorKey((key) => key + 1);
    setIsRestoredDefault(true);
    setError(null);
  };

  const arm = () => {
    const problem = checkScript(buffer);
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
      <Suspense
        fallback={
          <InputControls.TextArea
            ariaLabel={SCRIPT_LABEL}
            textareaClassName="font-mono text-xs"
            rows={16}
            textareaProps={{ spellCheck: false, autoCapitalize: 'none', autoCorrect: 'off' }}
            value={buffer}
            onChange={edit}
          />
        }
      >
        <LazyPyBotCodeEditor
          key={editorKey}
          initialSource={buffer}
          ariaLabel={SCRIPT_LABEL}
          target="freighter"
          onChange={edit}
          onHandle={(handle) => {
            editor.current = handle;
          }}
        />
      </Suspense>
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
