import { useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { InputControls } from '@/components/elements/InputControlsNamespace';
import { Textarea as SourceTextBox } from '@/components/ui/textarea';
import { importPyBotScriptText, savePyBotScript } from '@/lib/pybotLibrary';
import { SettingsGroup } from './SettingsGroup';

export interface PyBotImportPanelProps {
  readonly onImported: (scriptId: string) => void;
}

/** Paste or upload (`.py` / `.json`) a PyBot script into the IndexedDB library. */
export function PyBotImportPanel({ onImported }: PyBotImportPanelProps) {
  const [name, setName] = useState('');
  const [source, setSource] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSave = () => {
    setError(null);
    const trimmedName = name.trim();
    const result = trimmedName
      ? savePyBotScript({ name: trimmedName, source })
      : importPyBotScriptText(source);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setName('');
    setSource('');
    onImported(result.script.id);
  };

  const handleFile = (file: File) => {
    setError(null);
    const fallbackName = file.name.replace(/\.(py|json)$/i, '') || 'Imported Script';
    void file
      .text()
      .then((text) => {
        const result = importPyBotScriptText(text, fallbackName);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        onImported(result.script.id);
      })
      .catch(() => {
        setError('Could not read the selected file.');
      });
  };

  return (
    <SettingsGroup label="Import script">
      <InputControls.SearchField
        type="text"
        value={name}
        onChange={setName}
        placeholder="Script name (optional for JSON)"
        ariaLabel="Script name"
        clearable={false}
        inputClassName="min-h-[44px]"
      />
      <SourceTextBox
        value={source}
        onChange={(event) => setSource(event.target.value)}
        placeholder="Paste Python source or a PyBot JSON bundle…"
        aria-label="Python script source"
        rows={5}
        className="font-mono text-xs"
      />
      <div className="flex flex-wrap items-center gap-2">
        <ActionButton
          type="button"
          variant="secondary"
          onClick={handleSave}
          disabled={source.trim() === ''}
        >
          Save script
        </ActionButton>
        <InputControls.FileInput
          onChange={handleFile}
          accept=".py,.json"
          triggerLabel="Upload .py / .json"
          triggerVariant="outline"
        />
      </div>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </SettingsGroup>
  );
}
