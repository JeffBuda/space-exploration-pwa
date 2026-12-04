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
 * DebugTab — hosts the session-only 'Show WIP Features' toggle,
 * which reveals genuinely WIP controls elsewhere in the shell (Game tab guides).
 * The actual debug log viewer has moved to the Debug Log tab.
 */
export function DebugTab({
  showWipFeatures = false,
  onToggleShowWipFeatures = () => {},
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
      <p className="text-[10px] text-muted-foreground">
        Default: Verified features only (in-memory session toggle)
      </p>
    </div>
  );
}
