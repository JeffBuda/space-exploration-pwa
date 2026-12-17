import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { DANGER_SECTION_CAPTION, SECTION_CAPTION } from './sectionCaption';

/** The bordered card every settings-style group (Debug, Game) puts its controls in. */
export const GROUP_CARD = 'space-y-3 rounded-xl border border-border bg-muted/30 p-3';

const DANGER_GROUP_CARD = 'space-y-3 rounded-xl border border-destructive/50 bg-destructive/5 p-3';

export interface SettingsGroupProps {
  readonly label: string;
  readonly children: ReactNode;
  /** Tints the caption and card red, for actions that erase something. */
  readonly danger?: boolean;
  /** Extra classes on the card, e.g. a row layout for side-by-side buttons. */
  readonly cardClassName?: string;
}

/** One labelled iOS-Settings-style group: caption heading above a bordered card. */
export function SettingsGroup({
  label,
  children,
  danger = false,
  cardClassName,
}: SettingsGroupProps) {
  return (
    <section aria-label={label} className="space-y-1.5">
      <h3 data-ux-critical className={danger ? DANGER_SECTION_CAPTION : SECTION_CAPTION}>
        {label}
      </h3>
      <div className={cn(danger ? DANGER_GROUP_CARD : GROUP_CARD, cardClassName)}>{children}</div>
    </section>
  );
}
