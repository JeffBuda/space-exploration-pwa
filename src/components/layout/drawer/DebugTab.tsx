import type { ReactNode } from 'react';
import { noop } from '@/lib/noop';
import { InputControls } from '@/components/elements/InputControlsNamespace';
import { isControlEnabled } from '@/lib/featureFlags';
import type { MinigameDebugProps } from '@/lib/minigameDebug.types';
import { MinigameDebugPanel } from './MinigameDebugPanel';
import { SECTION_CAPTION } from './sectionCaption';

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
  /** Negative credit balance that ends a run in bankruptcy. */
  bankruptcyCreditLimit?: number;
  /** Fired when the bankruptcy limit input is committed. */
  onSetBankruptcyCreditLimit?: (limitCredits: number) => void;
  /** The Minigames section: every game's parameters and the writes; absent hides it. */
  minigameDebug?: MinigameDebugProps;
}

const GROUP_CARD = 'space-y-3 rounded-xl border border-border bg-muted/30 p-3';

/** One labelled iOS-Settings-style group: caption heading above a bordered card. */
function DebugGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="space-y-1.5">
      <h3 data-ux-critical className={SECTION_CAPTION}>
        {label}
      </h3>
      {children}
    </section>
  );
}

interface WipFeaturesToggleProps {
  showWipFeatures: boolean;
  onToggleShowWipFeatures: () => void;
}

/** Session-only toggle revealing genuinely WIP controls elsewhere in the shell. */
function WipFeaturesToggle({ showWipFeatures, onToggleShowWipFeatures }: WipFeaturesToggleProps) {
  if (!isControlEnabled('debug.show-wip-features', showWipFeatures)) return null;
  return (
    <DebugGroup label="Session">
      <div className={GROUP_CARD}>
        <InputControls.ToggleSwitch
          checked={showWipFeatures}
          onChange={onToggleShowWipFeatures}
          label="Show WIP Features"
          switchClassName="min-h-[44px]"
          ariaChecked={showWipFeatures}
        />
        <p data-ux-critical className="text-label text-muted-foreground">
          Default: Verified features only (in-memory session toggle)
        </p>
      </div>
    </DebugGroup>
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
    <div className="space-y-1">
      <InputControls.Stepper
        value={value}
        min={0}
        max={maxEnergy}
        onChange={onChange}
        label="Energy"
        maxButtonLabel="Max"
      />
      <p data-ux-critical className="text-label text-muted-foreground tabular-nums">
        {`${value} / ${maxEnergy} EN`}
      </p>
    </div>
  );
}

/** Negative bankruptcy limit stepper with its rule note. */
function BankruptcyLimitInput({
  value,
  onChange,
}: {
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-1">
      <InputControls.Stepper
        value={value}
        min={-999999}
        max={-1}
        onChange={onChange}
        label="Bankruptcy limit (CR)"
      />
      <p data-ux-critical className="text-label text-muted-foreground">
        Run ends in bankruptcy when an hourly bill takes Credits below this limit.
      </p>
    </div>
  );
}

/**
 * DebugTab — grouped developer controls: the session-only 'Show WIP Features' toggle
 * (reveals genuinely WIP controls elsewhere in the shell), debug value inputs for
 * Credits and Energy, and per-minigame tuning. The debug log viewer lives in the Log tab.
 */
/** The Ship group: credits, energy and the bankruptcy limit, with their defaults. */
function ShipDebugGroup({
  credits = 0,
  onSetCredits = noop,
  energy = 0,
  maxEnergy = 100,
  onSetEnergy = noop,
  bankruptcyCreditLimit = -100,
  onSetBankruptcyCreditLimit = noop,
}: DebugTabProps) {
  return (
    <DebugGroup label="Ship">
      <div className={GROUP_CARD}>
        <CreditsInput value={credits} onChange={onSetCredits} />
        <EnergyInput value={energy} maxEnergy={maxEnergy} onChange={onSetEnergy} />
        <BankruptcyLimitInput value={bankruptcyCreditLimit} onChange={onSetBankruptcyCreditLimit} />
      </div>
    </DebugGroup>
  );
}

export function DebugTab({
  showWipFeatures = false,
  onToggleShowWipFeatures = noop,
  credits,
  onSetCredits,
  energy,
  maxEnergy,
  onSetEnergy,
  bankruptcyCreditLimit,
  onSetBankruptcyCreditLimit,
  minigameDebug,
}: DebugTabProps = {}) {
  return (
    <div className="space-y-4">
      <WipFeaturesToggle
        showWipFeatures={showWipFeatures}
        onToggleShowWipFeatures={onToggleShowWipFeatures}
      />
      <ShipDebugGroup
        credits={credits}
        onSetCredits={onSetCredits}
        energy={energy}
        maxEnergy={maxEnergy}
        onSetEnergy={onSetEnergy}
        bankruptcyCreditLimit={bankruptcyCreditLimit}
        onSetBankruptcyCreditLimit={onSetBankruptcyCreditLimit}
      />
      {minigameDebug ? <MinigameDebugPanel {...minigameDebug} /> : null}
    </div>
  );
}
