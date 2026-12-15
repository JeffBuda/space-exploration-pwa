import { ModalSheet } from '@/components/elements/ModalSheet';
import { StatusBadge } from '@/components/elements/StatusBadge';

export interface AwayRow {
  readonly id: string;
  readonly text: string;
  /** Smaller second line, e.g. a payout or a time left. */
  readonly detail?: string;
  /** Chip after the text, e.g. `★ New`. */
  readonly badge?: string;
}

export interface AwaySection {
  readonly id: 'summary' | 'finished' | 'gained' | 'waiting' | 'lost';
  readonly title: string;
  readonly rows: readonly AwayRow[];
}

export interface WelcomeBackModalProps {
  open: boolean;
  /** Plain Resume: dismiss and stay where the offline pass left the ship. */
  onClose: () => void;
  /** Formatted offline duration in DHMS, e.g. `1d 2h 30m 15s`. Computed by the shell via
   * `formatElapsedDurationDHMS` from the engine (components may not import engine). */
  offlineDurationDHMS: string;
  sections: readonly AwaySection[];
  /** Best next move; shown as the secondary button beside Resume. */
  cta?: { label: string; onPress: () => void };
}

function AwaySectionBlock({ section }: { section: AwaySection }) {
  return (
    <section
      aria-label={section.title}
      data-testid={`welcome-back-${section.id}`}
      className="space-y-1"
    >
      <h3 className="text-label font-semibold tracking-wide text-muted-foreground uppercase">
        {section.title}
      </h3>
      <ul className="space-y-1">
        {section.rows.map((row) => (
          <li
            key={row.id}
            className="rounded-lg border border-border bg-muted/30 p-2 text-left text-body text-foreground"
          >
            <span className="font-semibold">{row.text}</span>
            {row.badge ? (
              <StatusBadge tone="success" compact className="ml-2">
                {row.badge}
              </StatusBadge>
            ) : null}
            {row.detail ? <p className="text-label text-muted-foreground">{row.detail}</p> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * WelcomeBackModal — the away report, shown after the page was hidden longer than 60 seconds.
 * A dialog centered in the iOS visible viewport with Finished / Gained / Waiting / Lost sections
 * (empty ones are omitted). Resume is the primary action; the best next move sits beside it.
 * Pure composition over elemental components.
 */
export function WelcomeBackModal({
  open,
  onClose,
  offlineDurationDHMS,
  sections,
  cta,
}: WelcomeBackModalProps) {
  return (
    <ModalSheet
      open={open}
      variant="centered"
      explicitDismiss
      title="Welcome Back!"
      primaryActionLabel="Resume"
      onPrimaryAction={onClose}
      secondaryActionLabel={cta ? cta.label : ''}
      onSecondaryAction={cta?.onPress}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <p className="text-center text-2xl font-bold text-foreground tabular-nums">
        {`Away for ${offlineDurationDHMS}`}
      </p>
      {sections.length === 0 ? (
        <p className="text-body text-secondary-foreground">Nothing changed while you were away.</p>
      ) : (
        sections.map((section) => <AwaySectionBlock key={section.id} section={section} />)
      )}
    </ModalSheet>
  );
}
