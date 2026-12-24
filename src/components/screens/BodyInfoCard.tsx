import { Globe, Shield, ShieldAlert, X } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { getElementBySymbol, type CelestialBody } from '@/lib/game';

export interface BodyInfoCardProps {
  /** The body the player picked on the Star Map. */
  body: CelestialBody;
  /** Name of the parent planet when `body` is a moon. */
  parentName?: string;
  /** Clears the pick; omitted when the card is read-only. */
  onClose?: () => void;
}

function SafetyTag({ body }: { body: CelestialBody }) {
  if (!body.scanned) {
    return (
      <StatusBadge tone="neutral" compact>
        Unscanned
      </StatusBadge>
    );
  }
  return body.safety === 'unsafe' ? (
    <StatusBadge tone="danger" compact>
      <ShieldAlert className="h-3 w-3" /> Unsafe
    </StatusBadge>
  ) : (
    <StatusBadge tone="success" compact>
      <Shield className="h-3 w-3" /> Safe
    </StatusBadge>
  );
}

function resourceSymbols(body: CelestialBody): string[] {
  return body.scanned ? body.minableElements.map((m) => m.symbol) : body.preScanHints;
}

function ResourceLine({ body }: { body: CelestialBody }) {
  const symbols = resourceSymbols(body);
  const label = body.scanned ? 'Resources' : 'Spectral hints';
  return (
    <div className="flex flex-wrap items-center gap-1 text-label text-muted-foreground">
      <span>{label}:</span>
      {symbols.length === 0 ? <span>None detected</span> : null}
      {symbols.map((symbol) => (
        <StatusBadge
          key={symbol}
          tone="neutral"
          compact
          className="h-5 px-1.5"
          title={getElementBySymbol(symbol)?.name}
        >
          {symbol}
        </StatusBadge>
      ))}
      {body.scanned ? null : <span>· scan on arrival for full survey</span>}
    </div>
  );
}

/**
 * BodyInfoCard — read-only summary of the planet or moon selected on the Star
 * Map: name, kind, safety (only once scanned) and what can be mined there (full
 * resource list once scanned, spectral hints before).
 */
export function BodyInfoCard({ body, parentName, onClose }: BodyInfoCardProps) {
  return (
    <section
      aria-label={`${body.name} details`}
      data-testid="body-info-card"
      className="w-full space-y-1 rounded-lg border border-primary/50 bg-muted/40 px-3 py-2"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Globe className="h-4 w-4 shrink-0 text-primary" />
          <span className="truncate text-sm font-semibold text-foreground">{body.name}</span>
          <span className="shrink-0 text-label text-muted-foreground capitalize">
            {body.type}
            {parentName ? ` of ${parentName}` : ''}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <SafetyTag body={body} />
          {onClose ? (
            <ActionButton
              variant="ghost"
              size="icon"
              aria-label={`Deselect ${body.name}`}
              onClick={onClose}
            >
              <X className="h-3.5 w-3.5" />
            </ActionButton>
          ) : null}
        </div>
      </div>
      <ResourceLine body={body} />
    </section>
  );
}
