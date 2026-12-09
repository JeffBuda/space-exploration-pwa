import { useState, type ReactNode } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { ModalSheet } from '@/components/elements/ModalSheet';
import { StatusBadge, type StatusTone } from '@/components/elements/StatusBadge';
import { TOTAL_CODEX_ELEMENTS } from '@/engine/constants';
import { Clock, ClipboardList, Gem, Radar, Rocket, Share2, X } from 'lucide-react';

interface TeaserElement {
  readonly symbol: string;
  readonly tone: StatusTone;
}

const ELEMENT_TEASER: readonly TeaserElement[] = [
  { symbol: 'H', tone: 'success' },
  { symbol: 'He', tone: 'success' },
  { symbol: 'Li', tone: 'neutral' },
  { symbol: 'C', tone: 'success' },
  { symbol: 'O', tone: 'success' },
  { symbol: 'Na', tone: 'neutral' },
  { symbol: 'Si', tone: 'neutral' },
  { symbol: 'Fe', tone: 'neutral' },
  { symbol: 'Au', tone: 'caution' },
];

const LOOP_STEPS: readonly { icon: ReactNode; title: string; detail: string }[] = [
  { icon: <Radar />, title: 'Scan worlds', detail: 'See which elements hide on each body' },
  { icon: <Gem />, title: 'Mine & discover', detail: 'Every new element lands in your Codex' },
  { icon: <ClipboardList />, title: 'Take contracts', detail: 'Deliveries fund the next jump' },
];

function MissionHero() {
  return (
    <div className="space-y-2 text-center">
      <div
        className="flex flex-wrap justify-center gap-1.5"
        aria-hidden="true"
        data-testid="mission-brief-teaser"
      >
        {ELEMENT_TEASER.map(({ symbol, tone }) => (
          <StatusBadge key={symbol} tone={tone} compact>
            {symbol}
          </StatusBadge>
        ))}
      </div>
      <h1 className="text-display font-bold text-foreground">Fill the periodic table.</h1>
      <p className="text-body text-muted-foreground">
        Chart a hand-made galaxy, mine its worlds and discover all{' '}
        <strong className="text-foreground">{TOTAL_CODEX_ELEMENTS} elements</strong>.
      </p>
    </div>
  );
}

function LoopSteps() {
  return (
    <ol className="space-y-2 rounded-xl border border-border bg-card p-3" aria-label="How to play">
      {LOOP_STEPS.map(({ icon, title, detail }) => (
        <li key={title} className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary [&>svg]:h-6 [&>svg]:w-6">
            {icon}
          </span>
          <span>
            <span className="block text-body font-semibold text-foreground">{title}</span>
            <span className="block text-label text-muted-foreground">{detail}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

function InstallSheet({ onClose }: { onClose: () => void }) {
  return (
    <ModalSheet
      title="Add to Home Screen"
      description="Play offline and keep your save safe."
      primaryActionLabel="Got it"
      onPrimaryAction={onClose}
      secondaryActionLabel=""
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <ol className="list-decimal space-y-1 pl-5 text-body text-foreground">
        <li>Tap Share</li>
        <li>Scroll to “Add to Home Screen”</li>
        <li>Tap Add, then launch Space Explorer from your Home Screen</li>
      </ol>
      <p className="text-label text-warning">
        Safari erases a website's saved data after 7 days without a visit. An installed Home Screen
        app is exempt, so your save stays put.
      </p>
    </ModalSheet>
  );
}

function InstallTip({ onHow, onDismiss }: { onHow: () => void; onDismiss: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
      <Share2 className="h-6 w-6 shrink-0 text-primary" aria-hidden="true" />
      <p className="min-w-0 flex-1 text-label text-muted-foreground">
        <strong className="block text-body text-foreground">Add to Home Screen</strong>
        Offline play · keeps your save safe
      </p>
      <ActionButton variant="outline" onClick={onHow}>
        How?
      </ActionButton>
      <ActionButton variant="ghost" iconOnly aria-label="Dismiss install tip" onClick={onDismiss}>
        <X className="h-4 w-4" />
      </ActionButton>
    </div>
  );
}

/**
 * MissionBriefScreen — first-launch brief (INSTALL_GATE): premise, the three-step loop and the
 * check-in rhythm, with a soft, dismissible Add-to-Home-Screen tip. Never blocks play.
 */
export function MissionBriefScreen() {
  const [tipDismissed, setTipDismissed] = useState(false);
  const [howOpen, setHowOpen] = useState(false);
  return (
    <div className="flex flex-col gap-3 p-4">
      <p className="flex items-center justify-center gap-2 text-label font-bold tracking-widest text-muted-foreground uppercase">
        <Rocket className="h-4 w-4" aria-hidden="true" />
        Space Explorer · Mission Brief
      </p>
      <MissionHero />
      <LoopSteps />
      <p className="flex items-center justify-center gap-2 text-center text-label text-muted-foreground">
        <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
        Play in 1–3 minute check-ins · mining continues while you're away
      </p>
      {tipDismissed ? null : (
        <InstallTip onHow={() => setHowOpen(true)} onDismiss={() => setTipDismissed(true)} />
      )}
      {howOpen ? <InstallSheet onClose={() => setHowOpen(false)} /> : null}
    </div>
  );
}

export interface MissionBriefActionDockProps {
  onBegin?: () => void;
}

/** MissionBriefActionDock — the single primary CTA that starts the run. */
export function MissionBriefActionDock({ onBegin }: MissionBriefActionDockProps) {
  return (
    <ActionButton variant="default" className="min-h-[56px] w-full text-base" onClick={onBegin}>
      <Rocket className="mr-2 h-5 w-5" /> Begin mission
    </ActionButton>
  );
}
