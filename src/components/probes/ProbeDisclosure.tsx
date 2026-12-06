import { useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';

interface ProbeDisclosureProps {
  /** Region name and toggle label, e.g. "Launch Probe". */
  label: string;
  /** Short status chip kept visible while collapsed, e.g. "In flight: 1". */
  summary: string;
  children: ReactNode;
}

/**
 * A probe panel that stays a single 44px row until tapped, so the probe
 * controls never push a screen's own actions below the fold.
 */
export function ProbeDisclosure({ label, summary, children }: ProbeDisclosureProps) {
  const [open, setOpen] = useState(false);
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <section
      aria-label={label}
      className="w-full rounded-lg border border-border bg-muted/30 px-3 py-1"
    >
      <ActionButton
        variant="ghost"
        className="h-11 w-full justify-between px-1"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="flex items-center gap-2 text-xs font-medium text-secondary-foreground">
          <Chevron className="h-4 w-4" /> {label}
        </span>
        <StatusBadge tone="secondary" compact>
          {summary}
        </StatusBadge>
      </ActionButton>
      {open ? <div className="space-y-2 pb-2">{children}</div> : null}
    </section>
  );
}
