import { noop } from '@/lib/noop';
import { useCallback, useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { NewRunConfirm } from '@/components/game/NewRunConfirm';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { InputControls } from '@/components/elements/InputControlsNamespace';
import { isControlEnabled } from '@/lib/featureFlags';
import type { ActiveLoanView } from '@/lib/loanView';
import { DANGER_SECTION_CAPTION, SECTION_CAPTION } from './sectionCaption';
import { LoansSection } from './LoansSection';

export interface GameTabProps {
  /** Active bank loans with live payoff figures; omitted on screens without them. */
  loans?: readonly ActiveLoanView[];
  /** Pay one loan off in full (early payoff waives unearned interest). */
  onPayoffLoan?: (loanId: string) => void;
  onViewGuide?: () => void;
  onInstallGuide?: () => void;
  onForceUpdate?: () => void;
  /** Called with the validated save JSON when a file is chosen. */
  onExportSave?: () => void;
  onImportSave?: (saveJson: string) => void;
  onNewRun?: () => void;
  /** Current run seed, offered as Copy in the New Run confirmation. */
  seed?: string;
  /** Whether the in-memory 'Show WIP Features' toggle is on. Default: false. */
  showWipFeatures?: boolean;
  /** Whether the screen help bar is visible. Default: true. */
  showHelpBar?: boolean;
  /** Fired when the 'Show Next Step' toggle is clicked. */
  onToggleShowHelpBar?: () => void;
  /** Fired when the Import Save trigger is clicked (before the file dialog opens). */
  onTriggerClick?: () => void;
}

interface HelpBarToggleProps {
  showHelpBar: boolean;
  onToggleShowHelpBar: () => void;
}

/** Shows or hides the read-only help bar above every screen's action dock. */
function HelpBarToggle({ showHelpBar, onToggleShowHelpBar }: HelpBarToggleProps) {
  if (!isControlEnabled('game.show-help-bar', false)) return null;
  return (
    <InputControls.ToggleSwitch
      checked={showHelpBar}
      onChange={onToggleShowHelpBar}
      className="w-full"
      label="Show Next Step"
      switchClassName="min-h-[44px]"
      ariaChecked={showHelpBar}
    />
  );
}

/**
 * Game tab — game utilities: guides, cache refresh, Export/Import Save, New Run.
 * Import Save reads a local JSON file client-side; nothing is sent over the
 * network. The shell validates and restores the run. On desktop the buttons are
 * right-aligned (content-sized, capped by ActionButton) instead of left-stacked.
 */
export function GameTab(props: GameTabProps) {
  const {
    loans,
    onPayoffLoan,
    onViewGuide,
    onInstallGuide,
    onForceUpdate,
    onExportSave,
    onImportSave,
    onNewRun,
    seed,
    onTriggerClick,
    showWipFeatures = false,
    showHelpBar = true,
    onToggleShowHelpBar = noop,
  } = props;
  const [importError, setImportError] = useState(false);

  const handleImportFile = useCallback(
    (file: File): void => {
      setImportError(false);
      void file.text().then((json) => {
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

  return (
    <div className="space-y-4">
      {showWipFeatures ? (
        <div className="flex flex-col gap-2 lg:items-end">
          <ActionButton variant="outline" className="w-full" onClick={onViewGuide}>
            <span>View Game Guide</span>
            <StatusBadge tone="caution" compact className="ml-2">
              WIP
            </StatusBadge>
          </ActionButton>
          <ActionButton variant="outline" className="w-full" onClick={onInstallGuide}>
            <span>iOS Install Guide</span>
            <StatusBadge tone="caution" compact className="ml-2">
              WIP
            </StatusBadge>
          </ActionButton>
          <ActionButton variant="outline" className="w-full" onClick={onForceUpdate}>
            <span>Force UI Update (Preserve Save)</span>
            <StatusBadge tone="caution" compact className="ml-2">
              WIP
            </StatusBadge>
          </ActionButton>
        </div>
      ) : null}
      <LoansSection loans={loans ?? []} onPayoffLoan={onPayoffLoan} />
      <section aria-label="Save data" className="space-y-1.5">
        <h3 data-ux-critical className={SECTION_CAPTION}>
          Save data
        </h3>
        <div className="flex flex-col gap-2 lg:items-end">
          <ActionButton variant="outline" className="w-full" onClick={onExportSave}>
            <span>Export Save</span>
          </ActionButton>
          <InputControls.FileInput
            onChange={handleImportFile}
            accept=".json"
            triggerLabel="Import Save"
            triggerVariant="outline"
            disabled={!onImportSave}
            onTriggerClick={onTriggerClick}
            triggerClassName="w-full"
          />
          {importError ? (
            <p data-ux-critical className="text-label text-destructive">
              Invalid save file
            </p>
          ) : null}
        </div>
      </section>
      <div className="border-t border-border pt-2 lg:self-stretch" />
      <section aria-label="Danger zone" className="space-y-1.5">
        <h3 data-ux-critical className={DANGER_SECTION_CAPTION}>
          Danger zone
        </h3>
        <div className="flex flex-col gap-2 lg:items-end">
          <NewRunConfirm
            label="New Run / Reset…"
            variant="destructive"
            className="w-full"
            onConfirm={onNewRun}
            seed={seed}
          />
        </div>
      </section>
      <div className="border-t border-border pt-2 lg:self-stretch" />
      <HelpBarToggle showHelpBar={showHelpBar} onToggleShowHelpBar={onToggleShowHelpBar} />
    </div>
  );
}
