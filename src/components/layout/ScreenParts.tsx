import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { TopHudBar } from '@/components/game/TopHudBar';
import { HelpSlot, type HelpSlotProps } from '@/components/layout/HelpSlot';
import { NextStepPill, type NextStepProps } from '@/components/layout/NextStepPill';
import type { HudStats } from '@/lib/hudStats';
import {
  BottomDrawer,
  DRAWER_BAR_HEIGHT_CLASS,
  type BottomDrawerTab,
  type BottomDrawerTabData,
  type DrawerPanelRenderer,
  type DrawerState,
} from './BottomDrawer';
import { ScreenHelpButton, type ScreenTutorial } from './ScreenHelp';
import { useScreenHelpOpen } from '@/hooks/useScreenHelpOpen';
import type { ScreenHelpContent } from '@/lib/screenHelpContent';
import { ScrollRegion } from '@/components/ui/ScrollRegion';

interface ScreenStatusBarSlotProps {
  showStatusBar: boolean;
  /** Soft keyboard up: no HUD row at all (not even the slim help row). */
  keyboardOpen?: boolean;
  displaySystemName: string;
  credits: number;
  energy: number;
  hudTitle?: string;
  hudStats?: HudStats;
  /** Mid-hop: the long "Traveling A → B" title fills the first row, so `Next?` moves down. */
  inTransit?: boolean;
  /** The HUD `Help` pill: in the title row, or alone on the slim hud-hidden row. */
  help?: ReactNode;
  /** The HUD `Next?` pill: on the wallet row, or beside `Help` on the slim hud-hidden row. */
  next?: ReactNode;
}

export function ScreenStatusBarSlot({
  keyboardOpen,
  showStatusBar,
  displaySystemName,
  credits,
  energy,
  hudTitle,
  hudStats,
  inTransit,
  help,
  next,
}: ScreenStatusBarSlotProps) {
  if (keyboardOpen) return null;
  if (!showStatusBar) {
    // No HUD (pre-game gate): the `Help` pill keeps its own slim row so guidance stays reachable.
    return help ? (
      <div className="flex shrink-0 items-center justify-end gap-1 px-2 pt-[max(var(--sat),0.5rem)]">
        {next}
        {help}
      </div>
    ) : null;
  }
  return (
    <TopHudBar
      systemName={hudTitle ?? displaySystemName}
      locationName={hudTitle ? displaySystemName : undefined}
      credits={credits}
      energy={energy}
      stats={hudStats}
      inTransit={inTransit}
      help={help}
      next={next}
    />
  );
}

interface ScreenMainProps {
  children: ReactNode;
  covered: boolean;
}

/**
 * ScreenMain — the scrollable middle viewport. It always fills the space between
 * the HUD and the action dock and never resizes: the drawer overlays it. While the open
 * drawer covers it, it is `inert` so it cannot be focused or tapped through the scrim.
 */
function ScreenMain({ children, covered }: ScreenMainProps) {
  return (
    <ScrollRegion
      data-testid="screen-main"
      aria-label="Active screen"
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
      inert={covered}
    >
      {children}
    </ScrollRegion>
  );
}

interface ScreenColumnProps extends HelpSlotProps {
  children: ReactNode;
  covered: boolean;
  /** Chromeless fullscreen: content only — no help bar, dock, spacer or drawer. */
  chromeless?: boolean;
  /** No bottom tab drawer (end-game screen): HUD, help strip and dock stay, tabs do not. */
  hideDrawer?: boolean;
  /** Soft keyboard up: the reserved tab-bar spacer collapses with the tab bar. */
  keyboardOpen?: boolean;
  actionDock?: ReactNode;
  /** The overlay drawer (collapsed tab bar + sheet). */
  drawer: ReactNode;
}

/**
 * ScreenColumn — the single-column stage below the HUD: scrollable content, help bar,
 * action dock, and the drawer's reserved tab-bar height. This is the mobile layout.
 * Chromeless (`chrome='none'`) it is the content alone, filling the stage, never inert.
 */
export function ScreenColumn({
  children,
  covered,
  chromeless,
  hideDrawer,
  keyboardOpen,
  helpAlert,
  actionDock,
  drawer,
}: ScreenColumnProps) {
  return (
    <div data-testid="screen-stage" className="relative flex min-h-0 flex-1 flex-col">
      <ScreenMain covered={chromeless ? false : covered}>{children}</ScreenMain>
      {chromeless ? null : (
        <>
          <HelpSlot helpAlert={helpAlert} />
          {actionDock ? (
            <div
              data-testid="screen-action-dock"
              className="flex shrink-0 flex-col gap-1 border-t border-border bg-card/95 p-2 pt-1 [&_button]:min-h-[48px]"
              inert={covered}
            >
              {actionDock}
            </div>
          ) : null}
          {/* Reserves the collapsed tab bar so the overlay drawer never covers the dock at rest. */}
          {hideDrawer || keyboardOpen ? null : (
            <div
              aria-hidden="true"
              data-testid="drawer-dock-spacer"
              className={cn('shrink-0', DRAWER_BAR_HEIGHT_CLASS)}
            />
          )}
          {hideDrawer ? null : drawer}
        </>
      )}
    </div>
  );
}

interface StatusSlotProps {
  chromeless: boolean;
  keyboardOpen: boolean;
  chrome: 'full' | 'hud-hidden' | 'none';
  displaySystemName: string;
  credits: number;
  energy: number;
  hudTitle?: string;
  hudStats?: HudStats;
  inTransit?: boolean;
  /** The screen's guidance; its id keys the tutorial. */
  screenHelp: ScreenHelpContent;
  tutorial?: ScreenTutorial;
  /** Expanded drawer tab guidance overriding `screenHelp`; omitted when collapsed. */
  tabHelp?: ScreenHelpContent;
  /** The next step behind the `Next?` pill; omitted hides the pill. */
  nextStrip?: NextStepProps;
}

/**
 * The HUD status slot — not mounted at all while chromeless, not even its slim help row. It owns the
 * Help dialog's open state: the soft keyboard unmounts the HUD row, and the dialog must survive that.
 */
/**
 * The Help dialog's tutorial acknowledgement. It is present only once the saved run has loaded
 * and tutorial mode is on; otherwise the dialog is a plain help screen.
 */
function helpTutorialFor(tutorial: ScreenTutorial | undefined, screenId: string) {
  if (!tutorial?.enabled || !tutorial.ready) return undefined;
  return {
    understood: tutorial.understoodIds.includes(screenId),
    onUnderstoodChange: (next: boolean) => tutorial.onUnderstoodChange(screenId, next),
  };
}

export function StatusSlot(props: StatusSlotProps) {
  const { screenHelp } = props;
  const tutorial = helpTutorialFor(props.tutorial, screenHelp.id);
  const dueId = tutorial && !tutorial.understood ? screenHelp.id : null;
  const { open, setOpen } = useScreenHelpOpen(screenHelp.id, dueId);
  if (props.chromeless) return null;
  const help = (
    <ScreenHelpButton
      content={screenHelp}
      title={props.hudTitle ?? props.displaySystemName}
      tabHelp={props.tabHelp}
      open={open}
      onOpenChange={setOpen}
      tutorial={tutorial}
    />
  );
  const next = props.nextStrip ? <NextStepPill step={props.nextStrip} /> : undefined;
  return (
    <ScreenStatusBarSlot
      keyboardOpen={props.keyboardOpen}
      showStatusBar={props.chrome === 'full'}
      displaySystemName={props.displaySystemName}
      credits={props.credits}
      energy={props.energy}
      hudTitle={props.hudTitle}
      hudStats={props.hudStats}
      inTransit={props.inTransit}
      help={help}
      next={next}
    />
  );
}

interface PhoneDrawerProps {
  chromeless: boolean;
  isDeck: boolean;
  keyboardOpen: boolean;
  drawerState: DrawerState;
  activeTab: BottomDrawerTab;
  onDrawerStateChange: (state: DrawerState) => void;
  onTabChange: (tab: BottomDrawerTab) => void;
  tabs?: BottomDrawerTab[];
  defaultState?: DrawerState;
  drawerData: BottomDrawerTabData;
  renderPanel: DrawerPanelRenderer;
}

/**
 * The phone drawer — not created at all while chromeless or on the deck: it unmounts
 * instead of staying alive hidden behind the fullscreen child. Panel-local ephemeral
 * state is lost with it, except what the shell owns above `Screen` — the StarBot
 * chat draft (`useCopilotSession`) survives the switch.
 */
export function PhoneDrawer(props: PhoneDrawerProps) {
  if (props.chromeless || props.isDeck) return null;
  return (
    <BottomDrawer
      keyboardOpen={props.keyboardOpen}
      drawerState={props.drawerState}
      onDrawerStateChange={props.onDrawerStateChange}
      activeTab={props.activeTab}
      onTabChange={props.onTabChange}
      tabs={props.tabs}
      defaultState={props.defaultState}
      drawerData={props.drawerData}
      renderPanel={props.renderPanel}
    />
  );
}
