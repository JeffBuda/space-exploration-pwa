import { useCallback, useRef, useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';

export interface GameTabProps {
  onViewGuide?: () => void;
  onInstallGuide?: () => void;
  onForceUpdate?: () => void;
  /** Called with the validated save JSON when a file is chosen. */
  onExportSave?: () => void;
  onImportSave?: (saveJson: string) => void;
  onNewRun?: () => void;
  /** Whether the in-memory 'Show WIP Features' toggle is on. Default: false. */
  showWipFeatures?: boolean;
}

/**
 * Game tab — game utilities: guides, cache refresh, Export/Import Save, New Run.
 * Import Save reads a local JSON file client-side; nothing is sent over the
 * network. The shell validates and restores the run.
 */
export function GameTab(props: GameTabProps) {
  const {
    onViewGuide,
    onInstallGuide,
    onForceUpdate,
    onExportSave,
    onImportSave,
    onNewRun,
    showWipFeatures = false,
  } = props;
  const importFileInput = useRef<HTMLInputElement>(null);
  const [importError, setImportError] = useState(false);

  const handleImportFile = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>): void => {
      setImportError(false);
      const file = e.target.files?.[0];
      if (!file) return;
      file.text().then((json) => {
        e.target.value = '';
        if (!onImportSave) return;
        try {
          onImportSave(json);
        } catch {
          setImportError(true);
        }
      });
    },
    [onImportSave]
  );

  const handleOpenImportFile = useCallback((): void => {
    setImportError(false);
    importFileInput.current?.click();
  }, []);

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-secondary-foreground">Game Utilities</p>
      <div className="space-y-2">
        {showWipFeatures ? (
          <ActionButton variant="outline" className="w-full justify-start" onClick={onViewGuide}>
            <span>View Game Guide</span>
            <StatusBadge tone="alert" compact className="ml-2">
              WIP
            </StatusBadge>
          </ActionButton>
        ) : null}
        {showWipFeatures ? (
          <ActionButton variant="outline" className="w-full justify-start" onClick={onInstallGuide}>
            <span>iOS Install Guide</span>
            <StatusBadge tone="alert" compact className="ml-2">
              WIP
            </StatusBadge>
          </ActionButton>
        ) : null}
        {showWipFeatures ? (
          <ActionButton variant="outline" className="w-full justify-start" onClick={onForceUpdate}>
            <span>Force UI Update (Preserve Save)</span>
            <StatusBadge tone="alert" compact className="ml-2">
              WIP
            </StatusBadge>
          </ActionButton>
        ) : null}
        <div className="border-t border-border pt-2" />
        <ActionButton variant="outline" className="w-full justify-start" onClick={onExportSave}>
          <span>Export Save</span>
        </ActionButton>
        <ActionButton
          variant="outline"
          className="w-full justify-start"
          onClick={handleOpenImportFile}
          disabled={!onImportSave}
        >
          <span>Import Save</span>
        </ActionButton>
        {importError ? <p className="text-xs text-destructive">Invalid save file</p> : null}
        <div className="border-t border-border pt-2" />
        <ActionButton variant="destructive" className="w-full justify-start" onClick={onNewRun}>
          <span>New Run / Reset</span>
        </ActionButton>
      </div>
      <input ref={importFileInput} type="file" accept=".json" hidden onChange={handleImportFile} />
    </div>
  );
}
