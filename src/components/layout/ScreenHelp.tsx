import { useState } from 'react';
import { CircleHelp } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { ModalSheet } from '@/components/elements/ModalSheet';
import type { ScreenHelpContent } from '@/lib/screenHelpContent';
import { StarBotCommandExamples } from './StarBotCommandExamples';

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

/**
 * The scrolling part of the dialog: the summary, the next steps and, for the StarBot sub-tab,
 * every StarBot command example. The Close button sits outside it so it stays in view.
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
 * sub-tab's command examples, scrolls inside the dialog. It dismisses via its
 * close button, its Close action, the backdrop, or Escape.
 *
 * When a drawer sub-tab is expanded (`tabHelp` given), the sub-tab's guidance
 * overrides the screen's. The entry is snapshotted on tap, so the open dialog never
 * swaps copy underneath the player, and closing only closes the dialog —
 * the drawer behind it keeps its tab, scroll, and inputs untouched.
 */
export function ScreenHelpButton({ content, title, tabHelp }: ScreenHelpButtonProps) {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState<ShownHelp | null>(null);

  const openHelp = () => {
    setShown(
      tabHelp
        ? { content: tabHelp, title: tabHelp.title }
        : { content, title: title ?? content.title }
    );
    setOpen(true);
  };
  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) setShown(null);
  };

  const shownContent = shown?.content ?? content;
  return (
    <>
      <ActionButton
        variant="ghost"
        size="sm"
        data-testid="hud-help-button"
        aria-label="Help"
        aria-haspopup="dialog"
        className="-my-2 min-w-[44px] shrink-0 px-1"
        onClick={openHelp}
      >
        <span className="flex h-6 items-center gap-1 rounded-full bg-muted px-2 text-label font-medium whitespace-nowrap text-foreground">
          <CircleHelp aria-hidden="true" className="h-3.5 w-3.5" />
          Help
        </span>
      </ActionButton>
      <ModalSheet
        open={open}
        onOpenChange={handleOpenChange}
        variant="centered"
        footerActions={false}
        title={shown?.title ?? title ?? content.title}
      >
        <div className="flex flex-col space-y-3">
          <HelpBody content={shownContent} />
          <ActionButton
            variant="outline"
            className="min-w-[120px] self-center px-6"
            onClick={() => handleOpenChange(false)}
            aria-label="Close help"
          >
            Close
          </ActionButton>
        </div>
      </ModalSheet>
    </>
  );
}
