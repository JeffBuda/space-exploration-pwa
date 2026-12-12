import { noop } from '@/lib/noop';
import { InputControls } from '@/components/elements/InputControlsNamespace';
import { isControlEnabled } from '@/lib/featureFlags';
import type { MinigameDebugProps } from '@/lib/minigameDebug.types';
import { MinigameDebugPanel } from './MinigameDebugPanel';

export interface DebugTabProps {
  /** Whether the in-memory 'Show WIP Features' toggle is on. Default: false. */
  showWipFeatures?: boolean;
  /** Fired when the 'Show WIP Features' toggle is clicked. */
  onToggleShowWipFeatures?: () => void;
  /** Current credits value. */
  credits?: number;
  /** Fired when the credits input is committed. */
  onSetCredits?: (credits: number) => void;
  /** Current energy value. */
  energy?: number;
  /** Maximum energy value. */
  maxEnergy?: number;
  /** Fired when the energy input is committed. */
  onSetEnergy?: (energy: number) => void;
  /** The Minigames section: every game's parameters and the writes; absent hides it. */
  minigameDebug?: MinigameDebugProps;
}

interface WipFeaturesToggleProps {
  showWipFeatures: boolean;
  onToggleShowWipFeatures: () => void;
}

/** Debug log controls. Each button is gated on the feature registry:
 *  `verified` controls are shown by default; only genuinely WIP controls stay
 *  behind the in-memory 'Show WIP Features' session toggle. */
function WipFeaturesToggle({ showWipFeatures, onToggleShowWipFeatures }: WipFeaturesToggleProps) {
  return (
    <div className="flex flex-wrap gap-2">
      {isControlEnabled('debug.show-wip-features', showWipFeatures) && (
        <InputControls.ToggleSwitch
          checked={showWipFeatures}
          onChange={onToggleShowWipFeatures}
          label="Show WIP Features"
          switchClassName="min-h-[44px]"
          ariaChecked={showWipFeatures}
        />
      )}
    </div>
  );
}

/** Whole-integer credits input with stepper controls. */
function CreditsInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <InputControls.Stepper
      value={value}
      min={0}
      max={999999999}
      onChange={onChange}
      label="Credits"
      maxButtonLabel="Max"
    />
  );
}

/** Whole-integer energy input with stepper controls, clamped to maxEnergy. */
function EnergyInput({
  value,
  maxEnergy,
  onChange,
}: {
  value: number;
  maxEnergy: number;
  onChange: (v: number) => void;
}) {
  return (
    <InputControls.Stepper
      value={value}
      min={0}
      max={maxEnergy}
      onChange={onChange}
      label={`Energy / ${maxEnergy} EN`}
      maxButtonLabel="Max"
    />
  );
}

/**
 * DebugTab — hosts the session-only 'Show WIP Features' toggle (reveals genuinely WIP
 * controls elsewhere in the shell) and debug value inputs for Credits and Energy.
 * The actual debug log viewer has moved to the Log tab.
 */
export function DebugTab({
  showWipFeatures = false,
  onToggleShowWipFeatures = noop,
  credits = 0,
  onSetCredits = noop,
  energy = 0,
  maxEnergy = 100,
  onSetEnergy = noop,
  minigameDebug,
}: DebugTabProps = {}) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-secondary-foreground">Debug</p>
      <div className="flex flex-wrap gap-2">
        <WipFeaturesToggle
          showWipFeatures={showWipFeatures}
          onToggleShowWipFeatures={onToggleShowWipFeatures}
        />
      </div>
      <div className="grid grid-cols-1 gap-2">
        <CreditsInput value={credits} onChange={onSetCredits} />
        <EnergyInput value={energy} maxEnergy={maxEnergy} onChange={onSetEnergy} />
      </div>
      {minigameDebug ? <MinigameDebugPanel {...minigameDebug} /> : null}
      <p className="text-label text-muted-foreground">
        Default: Verified features only (in-memory session toggle)
      </p>
    </div>
  );
}
