import { Globe, Shield, ShieldAlert } from 'lucide-react';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { getElementBySymbol, type CelestialBody } from '@/lib/game';

export interface BodyInfoCardProps {
  /** The body the player tapped in the star system hub. */
  body: CelestialBody;
  /** Name of the parent planet when `body` is a moon. */
  parentName?: string;
}

function SafetyTag({ body }: { body: CelestialBody }) {
  if (!body.scanned) {
    return (
      <StatusBadge tone="inactive" compact>
        Unscanned
      </StatusBadge>
    );
  }
  return body.safety === 'unsafe' ? (
    <StatusBadge tone="destructive" compact>
      <ShieldAlert className="h-3 w-3" /> Unsafe
    </StatusBadge>
  ) : (
    <StatusBadge tone="active" compact>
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
    <div className="flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">
      <span>{label}:</span>
      {symbols.length === 0 ? <span>None detected</span> : null}
      {symbols.map((symbol) => (
        <StatusBadge
          key={symbol}
          tone="secondary"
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
 * BodyInfoCard — read-only summary of the planet or moon selected in the system
 * hub: name, kind, safety (only once scanned) and what can be mined there (full
 * resource list once scanned, spectral hints before).
 */
export function BodyInfoCard({ body, parentName }: BodyInfoCardProps) {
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
          <span className="shrink-0 text-[11px] capitalize text-muted-foreground">
            {body.type}
            {parentName ? ` of ${parentName}` : ''}
          </span>
        </div>
        <SafetyTag body={body} />
      </div>
      <ResourceLine body={body} />
    </section>
  );
}
