import type { ReactNode } from 'react';
import { ScrollRegion } from '@/components/ui/ScrollRegion';
import { PANE_HELP, type PaneId } from '../help/paneHelp';
import type { IdeElement } from './element';
import { PaneHelpButton } from './PaneHelpButton';

interface IdePaneProps {
  readonly id: PaneId;
  /** Chips beside the title, such as a status badge. */
  readonly badge?: ReactNode;
  /** Buttons on the right of the header, before the help button. */
  readonly actions?: ReactNode;
  readonly children: ReactNode;
}

/** A titled pane with a help button; the body scrolls inside it, so the page never does. */
export function IdePane({ id, badge, actions, children }: IdePaneProps): IdeElement {
  const { title } = PANE_HELP[id];
  return (
    <section aria-label={title} className="flex min-h-0 min-w-0 flex-1 flex-col bg-card/40">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/30 px-2 py-1">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="truncate text-xs font-semibold">{title}</h2>
          {badge}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {actions}
          <PaneHelpButton paneId={id} />
        </div>
      </div>
      <ScrollRegion className="min-h-0 flex-1 overflow-auto">{children}</ScrollRegion>
    </section>
  );
}
