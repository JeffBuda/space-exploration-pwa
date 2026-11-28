import * as React from 'react';
import {
  Drawer,
  DrawerTrigger,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerFooter,
  DrawerClose,
} from '@/components/ui/drawer';
import { cn } from '@/lib/utils';
import { ChevronDown } from 'lucide-react';

interface DrawerItem {
  label: string;
  disabled?: boolean;
}

interface DrawerProps {
  snapPoints?: number[];
  activeSnapPoint?: number;
  items?: DrawerItem[];
  title?: string;
  description?: string;
  footerActions?: React.ReactNode;
  triggerLabel?: string;
  className?: string;
}

const DEFAULT_ITEMS: DrawerItem[] = [
  { label: 'Item 01' },
  { label: 'Item 02' },
  { label: 'Item 03' },
  { label: 'Item 04' },
  { label: 'Item 05 (disabled)', disabled: true },
];

function DrawerItemList({ items }: { items: DrawerItem[] }) {
  return (
    <div className="flex max-h-[55vh] flex-col gap-2 overflow-y-auto overscroll-contain px-4">
      {items.map((item, idx) => (
        <div
          key={`${item.label}-${idx}`}
          className={cn(
            'flex min-h-[44px] items-center rounded-lg border p-3 text-sm',
            item.disabled ? 'text-muted-foreground/60' : 'text-foreground'
          )}
        >
          {item.label}
        </div>
      ))}
    </div>
  );
}

/**
 * Drawer — elemental bottom sheet built on Vaul (shadcn/ui drawer wrapper).
 * Snap-point transitions (default 0.2 / 0.5 / 0.85), drag handle, an
 * overscroll-contain body container, and bottom safe-area spacing.
 */
function ElementalDrawer({
  snapPoints = [0.2, 0.5, 0.85],
  activeSnapPoint = 0.2,
  items = DEFAULT_ITEMS,
  title = 'Detail Sheet',
  description = 'Swipe or drag to dismiss.',
  footerActions,
  triggerLabel = 'Open Drawer',
  className,
}: DrawerProps) {
  return (
    <Drawer snapPoints={snapPoints} activeSnapPoint={activeSnapPoint}>
      <DrawerTrigger asChild>
        <button
          type="button"
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-3 text-sm font-medium text-primary-foreground shadow-lg shadow-primary/30 active:bg-primary-active"
        >
          <ChevronDown className="h-4 w-4" />
          <span>{triggerLabel}</span>
        </button>
      </DrawerTrigger>
      <DrawerContent className={cn('max-h-[85vh] overscroll-contain pb-[var(--sab)]', className)}>
        <DrawerHeader className="grid gap-1.5 p-4 text-center sm:text-left">
          <DrawerTitle>{title}</DrawerTitle>
          <DrawerDescription>{description}</DrawerDescription>
        </DrawerHeader>
        <DrawerItemList items={items} />
        <DrawerFooter className="mt-3 p-3">
          {footerActions}
          <DrawerClose asChild>
            <button
              type="button"
              className="flex min-h-[44px] w-full items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-secondary-foreground active:bg-accent"
            >
              Close
            </button>
          </DrawerClose>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}

export { ElementalDrawer };
