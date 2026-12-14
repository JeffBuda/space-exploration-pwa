import { ModalSheet } from '@/components/elements/ModalSheet';
import { StatusBadge } from '@/components/elements/StatusBadge';
import type { HudInfoContent } from '@/lib/hudInfo';

export interface HudInfoPopoverProps {
  /** Null hides the popover. */
  info: (HudInfoContent & { readonly value: string }) | null;
  onClose: () => void;
}

/**
 * HudInfoPopover — the explanation behind a tapped HUD pill: the live value,
 * what it means, and how it should change the player's next decision.
 * Tap-friendly counterpart to the desktop hover tooltips (`HUD_TIPS`).
 */
export function HudInfoPopover({ info, onClose }: HudInfoPopoverProps) {
  if (!info) return null;
  return (
    <ModalSheet
      open
      variant="centered"
      explicitDismiss
      title={info.title}
      primaryActionLabel="Got it"
      onPrimaryAction={onClose}
      secondaryActionLabel=""
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <div className="space-y-3" data-testid="hud-info-popover">
        <StatusBadge tone="action" compact>
          <span className="tabular-nums">{info.value}</span>
        </StatusBadge>
        <div>
          <h3 className="text-label font-semibold tracking-wide text-muted-foreground uppercase">
            What this is
          </h3>
          <p className="text-body text-foreground">{info.what}</p>
        </div>
        <div>
          <h3 className="text-label font-semibold tracking-wide text-muted-foreground uppercase">
            Why it matters
          </h3>
          <p className="text-body text-secondary-foreground">{info.matters}</p>
        </div>
      </div>
    </ModalSheet>
  );
}
