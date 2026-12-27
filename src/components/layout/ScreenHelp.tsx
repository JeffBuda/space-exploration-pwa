import { useState } from 'react';
import { CircleHelp } from 'lucide-react';
import { HudPillButton } from '@/components/elements/HudPillButton';
import { MapBadgeKey } from '@/components/map/MapBadgeKey';
import { MAP_BADGE_ORDER } from '@/lib/mapBadges';
import type { ScreenHelpContent } from '@/lib/screenHelpContent';
import { HelpDialog, type HelpTutorialAck } from './HelpDialog';
import { StarBotCommandExamples } from './StarBotCommandExamples';

/** Tutorial mode for the screen help: which screens the player has marked understood. */
export interface ScreenTutorial {
  /** Tutorial mode on: a screen's help opens on arrival until the player marks it understood. */
  readonly enabled: boolean;
  /** False until the saved run has loaded and no welcome-back notice is up, so nothing opens early. */
  readonly ready: boolean;
  /** Screen help ids the player has marked "I understand this screen". */
  readonly understoodIds: readonly string[];
  readonly onUnderstoodChange: (screenId: string, understood: boolean) => void;
}

export interface ScreenHelpButtonProps {
  /** The resolved guidance for the current screen, from the screen-help registry. */
  content: ScreenHelpContent;
  /** Modal header: the screen title the player already sees in the HUD. */
  title?: string;
  /**
   * Guidance for the bottom-drawer sub-tab expanded when the pill is tapped.
   * When given it overrides `content` (and its title) for that showing;
   * omitted when the drawer is collapsed, so the screen guidance shows.
   */
  tabHelp?: ScreenHelpContent;
  /** Whether the dialog is open. The owner holds it, so a HUD remount does not reset it. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Tutorial check for the screen's own guidance; absent when tutorial mode is off. */
  tutorial?: HelpTutorialAck;
}

/** One "Where you can go next" line, with its leading label emphasised. */
function NextStepLine({ step }: { step: string }) {
  const split = step.indexOf(': ');
  if (split === -1) return <li>{step}</li>;
  return (
    <li>
      <strong className="font-semibold text-foreground">{step.slice(0, split + 1)}</strong>{' '}
      {step.slice(split + 2)}
    </li>
  );
}

/** What each badge on a star means; the map's own key only lists the badges currently shown. */
function BadgeLegend() {
  return (
    <section aria-label="Map badges legend" className="space-y-1.5">
      <h3 className="text-xs font-semibold text-secondary-foreground">Map badges</h3>
      <MapBadgeKey kinds={MAP_BADGE_ORDER} />
    </section>
  );
}

/**
 * The scrolling part of the dialog: the summary, the next steps and, for the StarBot sub-tab,
 * every StarBot command example. The footer sits outside it so it stays in view.
 */
function HelpBody({ content }: { content: ScreenHelpContent }) {
  return (
    <div className="flex max-h-[60dvh] flex-col space-y-3 overflow-y-auto overscroll-contain pr-1">
      <p className="text-sm text-foreground">{content.summary}</p>
      <section aria-label="Where you can go next" className="space-y-1.5">
        <h3 className="text-xs font-semibold text-secondary-foreground">Where you can go next</h3>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          {content.nextSteps.map((step) => (
            <NextStepLine key={step} step={step} />
          ))}
        </ul>
      </section>
      {content.badgeLegend ? <BadgeLegend /> : null}
      {content.commandExamples ? <StarBotCommandExamples /> : null}
    </div>
  );
}

interface ShownHelp {
  content: ScreenHelpContent;
  title: string;
}

/**
 * ScreenHelpButton — the HUD `Help` pill. The pill itself matches the sibling
 * HUD chips (compact muted pill with an icon); the button around it keeps a
 * full 44px touch target. Tapping it opens a centered dialog with the guidance
 * registered for the current screen. Long guidance, such as the StarBot
 * sub-tab's command examples, scrolls inside the dialog. It closes with OK,
 * the close button, the backdrop, or Escape.
 *
 * When a drawer sub-tab is expanded (`tabHelp` given), the sub-tab's guidance
 * overrides the screen's. The entry is snapshotted on tap, so the open dialog never
 * swaps copy underneath the player, and closing only closes the dialog —
 * the drawer behind it keeps its tab, scroll, and inputs untouched.
 */
export function ScreenHelpButton({
  content,
  title,
  tabHelp,
  open,
  onOpenChange,
  tutorial,
}: ScreenHelpButtonProps) {
  const [shown, setShown] = useState<ShownHelp | null>(null);
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (!open) setShown(null);
  }

  const openHelp = () => {
    setShown(tabHelp ? { content: tabHelp, title: tabHelp.title } : null);
    onOpenChange(true);
  };
  const isScreenGuidance = shown === null;
  return (
    <>
      <HudPillButton
        icon={CircleHelp}
        label="Help"
        data-testid="hud-help-button"
        aria-label="Help"
        aria-haspopup="dialog"
        onClick={openHelp}
      />
      <HelpDialog
        open={open}
        onOpenChange={onOpenChange}
        title={shown?.title ?? title ?? content.title}
        tutorial={isScreenGuidance ? tutorial : undefined}
      >
        <HelpBody content={shown?.content ?? content} />
      </HelpDialog>
    </>
  );
}
