import { useState } from 'react';
import { Settings2 } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { ModalSheet } from '@/components/elements/ModalSheet';
import { PillGroup } from '@/components/elements/InputControls';
import { Stepper } from '@/components/elements/Stepper';
import {
  SPLIT_MAX_PERCENT,
  SPLIT_MIN_PERCENT,
  type DesktopDensity,
  type DesktopPrefs,
} from '@/lib/desktopPrefs';

const DENSITY_OPTIONS: { value: DesktopDensity; label: string }[] = [
  { value: 'compact', label: 'Compact' },
  { value: 'dense', label: 'Dense' },
];

export interface DesktopSettingsProps {
  prefs: DesktopPrefs;
  onSplitPercentChange: (percent: number) => void;
  onDensityChange: (density: DesktopDensity) => void;
  onReset: () => void;
}

/** DesktopSettings — gear button + sheet with the desktop-only layout preferences. */
export function DesktopSettings(props: DesktopSettingsProps) {
  const { prefs, onSplitPercentChange, onDensityChange, onReset } = props;
  const [open, setOpen] = useState(false);
  return (
    <>
      <ActionButton
        variant="ghost"
        size="icon"
        aria-label="Desktop layout settings"
        data-testid="desktop-settings-toggle"
        onClick={() => setOpen(true)}
      >
        <Settings2 className="h-4 w-4" />
      </ActionButton>
      <ModalSheet
        open={open}
        onOpenChange={setOpen}
        title="Desktop layout"
        description="Applies to wide screens only."
        primaryActionLabel="Done"
        onPrimaryAction={() => setOpen(false)}
        secondaryActionLabel="Reset to default"
        onSecondaryAction={onReset}
      >
        <div className="flex flex-col gap-3" data-testid="desktop-settings-body">
          <Stepper
            label="Stage width (%)"
            value={prefs.splitPercent}
            min={SPLIT_MIN_PERCENT}
            max={SPLIT_MAX_PERCENT}
            onChange={(v) => onSplitPercentChange(v)}
          />
          <PillGroup
            value={prefs.density}
            onChange={(v) => v && onDensityChange(v as DesktopDensity)}
            options={DENSITY_OPTIONS}
          />
          <p className="text-xs text-muted-foreground">
            You can also drag the divider between the panes; double-click it to reset.
          </p>
        </div>
      </ModalSheet>
    </>
  );
}
