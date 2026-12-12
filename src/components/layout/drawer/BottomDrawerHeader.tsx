import { useCallback, useState } from 'react';
import { ChevronUp, X } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { cn } from '@/lib/utils';
import type { ShellTabId } from '@/lib/shellTabs';
import { SHELL_TAB_ICONS, SHELL_TAB_LABELS } from './tabMeta';

const SWIPE_THRESHOLD_PX = 40;

type DrawerHeight = 'half' | 'full';

interface BottomDrawerHeaderProps {
  activeTab: ShellTabId;
  height: DrawerHeight;
  onCollapse: () => void;
  onToggleHeight: () => void;
}

/** Chevron that flips the open drawer between half and full height. */
function DrawerHeightToggle({ height, onToggle }: { height: DrawerHeight; onToggle: () => void }) {
  const isFull = height === 'full';
  return (
    <ActionButton
      variant="outline"
      iconOnly
      data-testid="drawer-height-toggle"
      data-drawer-height={height}
      className="h-12 min-h-[44px] w-12 min-w-[44px] shrink-0 border-2 border-primary bg-background text-primary hover:bg-primary/20"
      onClick={onToggle}
      aria-label={isFull ? 'Collapse drawer to half height' : 'Expand drawer to full height'}
    >
      <ChevronUp
        className={cn(
          'h-7 w-7 transition-transform duration-200 ease-out motion-reduce:transition-none',
          isFull && 'rotate-180'
        )}
        strokeWidth={3}
      />
    </ActionButton>
  );
}

/**
 * BottomDrawerHeader — title + close button shown while the drawer is open.
 * A downward swipe on it collapses the drawer. `touch-action: none` is applied to
 * this element only, so scrolling inside the tab panels is unaffected.
 */
export function BottomDrawerHeader({
  activeTab,
  height,
  onCollapse,
  onToggleHeight,
}: BottomDrawerHeaderProps) {
  const [pointerStartY, setPointerStartY] = useState<number | null>(null);
  const Icon = SHELL_TAB_ICONS[activeTab];

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (pointerStartY !== null && e.clientY - pointerStartY > SWIPE_THRESHOLD_PX) {
        onCollapse();
      }
      setPointerStartY(null);
    },
    [onCollapse, pointerStartY]
  );

  return (
    <div
      data-testid="bottom-drawer-header"
      className="relative flex min-h-[50px] shrink-0 touch-none items-center justify-between gap-2 border-b-2 border-primary/60 bg-primary/10 pr-1 pl-4 select-none"
      onPointerDown={(e) => setPointerStartY(e.clientY)}
      onPointerUp={handlePointerUp}
    >
      <span
        aria-hidden="true"
        data-testid="bottom-drawer-grabber"
        className="absolute top-1 left-1/2 h-1 w-10 -translate-x-1/2 rounded-full bg-primary/70"
      />
      <span className="flex min-w-0 items-center gap-2 text-base font-bold text-primary">
        <Icon className="h-5 w-5 shrink-0" />
        <span
          className="truncate"
          data-ux-critical
          data-ux-truncation="intentional"
          title={SHELL_TAB_LABELS[activeTab]}
        >
          {SHELL_TAB_LABELS[activeTab]}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-1">
        <DrawerHeightToggle height={height} onToggle={onToggleHeight} />
        <ActionButton
          variant="outline"
          iconOnly
          className="h-12 min-h-[44px] w-12 min-w-[44px] shrink-0 border-2 border-primary bg-background text-primary hover:bg-primary/20"
          onClick={onCollapse}
          aria-label="Collapse drawer"
        >
          <X className="h-7 w-7" strokeWidth={3} />
        </ActionButton>
      </span>
    </div>
  );
}
