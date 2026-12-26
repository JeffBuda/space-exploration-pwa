import { noop } from '@/lib/noop';
import { useCallback, useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { NewRunConfirm } from '@/components/game/NewRunConfirm';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { InputControls } from '@/components/elements/InputControlsNamespace';
import { isControlEnabled } from '@/lib/featureFlags';
import { SettingsGroup } from './SettingsGroup';

export interface GameTabProps {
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
  /** Tutorial mode: each screen's help opens on arrival until marked understood. Default: true. */
  tutorialEnabled?: boolean;
  onTutorialEnabledChange?: (enabled: boolean) => void;
  /** Clears every "I understand this screen" mark and turns the tutorial back on. */
  onResetTutorial?: () => void;
  /** The release version (package.json), shown at the top of the tab. */
  appVersion?: string;
}

/** The release version, first in the tab so a bug report can name the build. */
function VersionLabel({ version }: { readonly version: string }) {
  return (
    <StatusBadge tone="neutral" compact className="self-start">
      {`Version ${version}`}
    </StatusBadge>
  );
}

interface HelpBarToggleProps {
  showHelpBar: boolean;
  onToggleShowHelpBar: () => void;
}

/** Shows or hides the HUD `Next?` pill on every screen. */
function HelpBarToggle({ showHelpBar, onToggleShowHelpBar }: HelpBarToggleProps) {
  if (!isControlEnabled('game.show-help-bar', false)) return null;
  return (
    <>
      <InputControls.ToggleSwitch
        checked={showHelpBar}
        onChange={onToggleShowHelpBar}
        label="Show Next Step"
        switchClassName="min-h-[44px]"
        ariaChecked={showHelpBar}
      />
      <p data-ux-critical className="text-label text-muted-foreground">
        Shows the Next? pill in the top bar: the next suggested step and why it matters.
      </p>
    </>
  );
}

interface TutorialControlsProps {
  tutorialEnabled: boolean;
  onTutorialEnabledChange: (enabled: boolean) => void;
  onResetTutorial: () => void;
}

/** Tutorial mode switch and reset: the help for each screen opens until the player marks it understood. */
function TutorialControls({
  tutorialEnabled,
  onTutorialEnabledChange,
  onResetTutorial,
}: TutorialControlsProps) {
  return (
    <>
      <InputControls.ToggleSwitch
        checked={tutorialEnabled}
        onChange={onTutorialEnabledChange}
        label="Enable tutorial"
        switchClassName="min-h-[44px]"
        ariaChecked={tutorialEnabled}
      />
      <p className="text-label text-muted-foreground">
        Opens a screen&apos;s help when you arrive, until you tick &quot;I understand this
        screen&quot;.
      </p>
      <ActionButton variant="outline" className={ROW_BUTTON} onClick={onResetTutorial}>
        <span>Reset tutorial</span>
      </ActionButton>
      <p className="text-label text-muted-foreground">Shows every screen&apos;s help again.</p>
    </>
  );
}

/** Buttons stack on a phone and sit side by side, content-sized, on desktop. */
const BUTTON_ROW = 'flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center';
const ROW_BUTTON = 'w-full lg:w-auto';

function WipGuides(props: Pick<GameTabProps, 'onViewGuide' | 'onInstallGuide' | 'onForceUpdate'>) {
  const entries = [
    { label: 'View Game Guide', onClick: props.onViewGuide },
    { label: 'iOS Install Guide', onClick: props.onInstallGuide },
    { label: 'Force UI Update (Preserve Save)', onClick: props.onForceUpdate },
  ];
  return (
    <SettingsGroup label="Guides & updates" cardClassName={BUTTON_ROW}>
      {entries.map(({ label, onClick }) => (
        <ActionButton key={label} variant="outline" className={ROW_BUTTON} onClick={onClick}>
          <span>{label}</span>
          <StatusBadge tone="caution" compact className="ml-2">
            WIP
          </StatusBadge>
        </ActionButton>
      ))}
    </SettingsGroup>
  );
}

/**
 * Game tab — game utilities: guides, cache refresh, Export/Import Save, New Run.
 * Import Save reads a local JSON file client-side; nothing is sent over the
 * network. The shell validates and restores the run. Groups follow the Debug tab's
 * conventions: a caption above a bordered card.
 */
export function GameTab(props: GameTabProps) {
  const {
    onExportSave,
    onImportSave,
    onNewRun,
    seed,
    onTriggerClick,
    showWipFeatures = false,
    showHelpBar = true,
    onToggleShowHelpBar = noop,
    tutorialEnabled = true,
    onTutorialEnabledChange = noop,
    onResetTutorial = noop,
    appVersion,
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
    <div className="space-y-4 p-2">
      {appVersion ? <VersionLabel version={appVersion} /> : null}
      {showWipFeatures ? <WipGuides {...props} /> : null}
      <SettingsGroup label="Save data" cardClassName={BUTTON_ROW}>
        <ActionButton variant="outline" className={ROW_BUTTON} onClick={onExportSave}>
          <span>Export Save</span>
        </ActionButton>
        <InputControls.FileInput
          onChange={handleImportFile}
          accept=".json"
          triggerLabel="Import Save"
          triggerVariant="outline"
          disabled={!onImportSave}
          onTriggerClick={onTriggerClick}
          triggerClassName={ROW_BUTTON}
        />
        {importError ? (
          <p data-ux-critical className="text-label text-destructive">
            Invalid save file
          </p>
        ) : null}
      </SettingsGroup>
      <SettingsGroup label="Display">
        <HelpBarToggle showHelpBar={showHelpBar} onToggleShowHelpBar={onToggleShowHelpBar} />
        <TutorialControls
          tutorialEnabled={tutorialEnabled}
          onTutorialEnabledChange={onTutorialEnabledChange}
          onResetTutorial={onResetTutorial}
        />
      </SettingsGroup>
      <SettingsGroup label="Danger zone" danger>
        <NewRunConfirm
          label="New Run / Reset…"
          variant="destructive"
          className={ROW_BUTTON}
          onConfirm={onNewRun}
          seed={seed}
        />
      </SettingsGroup>
    </div>
  );
}
