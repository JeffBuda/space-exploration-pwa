import type { ReactNode } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';

/** Counts the Spaceport hub shows on its tiles. */
export interface PortHubBadges {
  /** Market elements the Codex has not discovered yet. */
  codexCount: number;
  /** Jobs on the board the player has not accepted. */
  newContractCount: number;
  /** Bank loans currently held. */
  activeLoanCount?: number;
}

export interface HubTileProps {
  icon: ReactNode;
  label: string;
  /** Short chip under the label, e.g. `★ 2 for Codex`. Omitted when there is nothing to say. */
  badge?: string;
  /** Spoken name when it should say more than the label (defaults to label plus badge). */
  ariaLabel?: string;
  expanded?: boolean;
  /** Marks the tile's label as UX-critical content for the browser layout audit (BT-3). */
  critical?: boolean;
  disabled?: boolean;
  onPress?: () => void;
}

/** HubTile — one tap target in the Spaceport hub grid: icon, label and an optional count chip. */
export function HubTile({
  icon,
  label,
  badge,
  ariaLabel,
  expanded,
  critical,
  disabled,
  onPress,
}: HubTileProps) {
  return (
    <ActionButton
      variant="secondary"
      className="h-auto min-h-[72px] w-full flex-col gap-1 py-2 lg:max-w-none"
      aria-label={ariaLabel ?? (badge ? `${label}, ${badge}` : label)}
      aria-expanded={expanded}
      disabled={disabled}
      data-row
      data-ux-critical={critical ? true : undefined}
      onClick={onPress}
    >
      <span className="flex items-center gap-2 font-semibold">
        {icon}
        {label}
      </span>
      {badge ? (
        <StatusBadge tone="action" compact className="h-5">
          {badge}
        </StatusBadge>
      ) : null}
    </ActionButton>
  );
}
