import { useCallback, useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { InputControls } from '@/components/elements/InputControlsNamespace';
import { isControlEnabled } from '@/lib/featureFlags';
import { copyTextSyncSafe, logStorage } from '@/lib/logStorage';

export interface DebugTabProps {
  /** Whether the in-memory 'Show WIP Features' toggle is on. Default: false. */
  showWipFeatures?: boolean;
  /** Fired when the 'Show WIP Features' toggle is clicked. */
  onToggleShowWipFeatures?: () => void;
  /** Whether the screen help bar is visible. Default: true. */
  showHelpBar?: boolean;
  /** Fired when the 'Show Help Bar' toggle is clicked. */
  onToggleShowHelpBar?: () => void;
}

interface HelpBarToggleProps {
  showHelpBar: boolean;
  onToggleShowHelpBar: () => void;
}

/** Shows or hides the read-only help bar above every screen's action dock. */
function HelpBarToggle({ showHelpBar, onToggleShowHelpBar }: HelpBarToggleProps) {
  if (!isControlEnabled('debug.show-help-bar', false)) return null;
  return (
    <InputControls.ToggleSwitch
      checked={showHelpBar}
      onChange={onToggleShowHelpBar}
      label="Show Help Bar"
      switchClassName="min-h-[44px]"
      ariaChecked={showHelpBar}
    />
  );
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

/**
 * DebugTab — hosts the session-only 'Show WIP Features' toggle (reveals genuinely WIP
 * controls elsewhere in the shell) and the 'Show Help Bar' toggle (the help text strip
 * above each screen's action dock).
 * The actual debug log viewer has moved to the Debug Log tab.
 */
export function DebugTab({
  showWipFeatures = false,
  onToggleShowWipFeatures = () => {},
  showHelpBar = true,
  onToggleShowHelpBar = () => {},
}: DebugTabProps = {}) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-secondary-foreground">Debug</p>
      <div className="flex flex-wrap gap-2">
        <WipFeaturesToggle
          showWipFeatures={showWipFeatures}
          onToggleShowWipFeatures={onToggleShowWipFeatures}
        />
        <HelpBarToggle showHelpBar={showHelpBar} onToggleShowHelpBar={onToggleShowHelpBar} />
      </div>
      <p className="text-[10px] text-muted-foreground">
        Default: Verified features only (in-memory session toggle)
      </p>
    </div>
  );
}
