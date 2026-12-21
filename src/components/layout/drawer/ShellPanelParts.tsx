import type { DrawerTabId } from '@/lib/featureFlags';
import type { ShellTabId } from '@/lib/shellTabs';
import { ShellSubTabBar } from './ShellSubTabBar';

export interface ShellPanelContext {
  /** Switches the sub-tab of the phone tab that is showing. */
  onPanelChange: (panel: DrawerTabId) => void;
  onCollapse: () => void;
  /** Soft keyboard up: the sub-tab row is not rendered, chat takes the height. */
  keyboardOpen?: boolean;
  /** Whether this build offers the Developer sub-tab on the Game tab. */
  showDeveloper?: boolean;
  /** Whether the PyBot sub-tab is enabled on the Comms tab. */
  showPyBot?: boolean;
}

/** A phone tab's panel: its sub-tab row above the selected sub-tab's content. */
export function ShellPanelFrame({
  tab,
  panel,
  ctx,
  children,
}: {
  tab: ShellTabId;
  panel: DrawerTabId;
  ctx: ShellPanelContext;
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <ShellSubTabBar
        tab={tab}
        panel={panel}
        showDeveloper={ctx.showDeveloper}
        showPyBot={ctx.showPyBot}
        keyboardOpen={ctx.keyboardOpen}
        onPanelChange={ctx.onPanelChange}
      />
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
    </div>
  );
}
