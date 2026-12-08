import { useState } from 'react';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { PillGroup } from '@/components/elements/InputControls';
import { StarSystemOrbitView } from '@/components/screens/StarSystemOrbitView';
import { Globe, Shield, ShieldAlert, ScanLine } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SOL_BODIES, type CelestialBody } from '@/lib/game';
import type { RouteSummary } from '@/engine/mapTypes';
import { ReadyDeliveryList } from '@/components/contracts/ReadyDeliveryList';
import type { DeliveryItem, SystemNameResolver } from '@/lib/contractView';
import { ProbeLaunchPanel } from '@/components/probes/ProbeLaunchPanel';
import type { ProbeLaunchView } from '@/lib/probeView';

interface StarSystemScreenProps {
  /** Screen heading: simple system name (e.g. "Sol") */
  systemName: string;
  /** Stable system id; with `originalSeed` it seeds the host star colour in Orbit View. */
  systemId?: string;
  /** World seed, for deterministic Orbit View visuals (star colour, orbit angles). */
  originalSeed?: string;
  /** System safety classification; omit until the system has been scanned (badge hidden). */
  systemSafety?: 'Safe' | 'Unsafe';
  /** Whether the current system hosts a Spaceport */
  hasSpaceport?: boolean;
  /** Celestial bodies in the current system (defaults to the Sol starter set). */
  bodies?: readonly CelestialBody[];
  /** Active route summary for the "Continue Route" CTA */
  routeSummary?: RouteSummary;
  /** Id of the body highlighted for the info card (not yet travelled to). */
  selectedBodyId?: string | null;
  /** Fired when the player taps a body: selects it for details; travel is a separate CTA. */
  onSelectBody?: (body: CelestialBody) => void;
  onOpenSpaceport?: () => void;
  /** Active contracts with delivery status; those due here render as Complete Delivery cards. */
  deliveries?: readonly DeliveryItem[];
  nameOf?: SystemNameResolver;
  onCompleteContract?: (contractId: string) => void;
  /** Launch Probe control; hidden when omitted. */
  probeLaunch?: ProbeLaunchView;
}

function SafetyBadge({ safety }: { safety: 'Safe' | 'Unsafe' }) {
  if (safety === 'Unsafe') {
    return (
      <StatusBadge tone="destructive" compact>
        <ShieldAlert className="h-3 w-3" /> Unsafe
      </StatusBadge>
    );
  }
  return (
    <StatusBadge tone="active" compact>
      <Shield className="h-3 w-3" /> Safe
    </StatusBadge>
  );
}

/** Safe / Unsafe tag, shown only once the body has been scanned. */
function BodySafetyTag({ body }: { body: CelestialBody }) {
  if (!body.scanned) return null;
  return body.safety === 'safe' ? (
    <StatusBadge tone="active" compact>
      <Shield className="h-3 w-3" /> Safe
    </StatusBadge>
  ) : (
    <StatusBadge tone="destructive" compact>
      <ShieldAlert className="h-3 w-3" /> Unsafe
    </StatusBadge>
  );
}

function BodyCard({
  body,
  selected,
  onSelect,
}: {
  body: CelestialBody;
  selected?: boolean;
  onSelect?: (b: CelestialBody) => void;
}) {
  return (
    <ActionButton
      variant="secondary"
      aria-pressed={selected}
      onClick={() => onSelect?.(body)}
      className={cn(
        'flex w-full items-center justify-between rounded-lg border border-border bg-muted/30 p-2.5 text-xs transition-colors hover:bg-muted/50',
        selected && 'border-primary ring-1 ring-primary'
      )}
    >
      <div className="flex items-center gap-2">
        <Globe className="h-4 w-4 text-muted-foreground" />
        <div>
          <div className="font-semibold text-foreground">{body.name}</div>
          <div className="text-[10px] text-muted-foreground">
            {body.type} ·{' '}
            {(body.scanned ? body.minableElements.map((m) => m.symbol) : body.preScanHints).join(
              ', '
            ) || 'No hints'}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-1">
        <BodySafetyTag body={body} />
        <ScanLine className="h-4 w-4 text-muted-foreground" />
      </div>
    </ActionButton>
  );
}

type HubView = 'orbit' | 'list';

const VIEW_OPTIONS = [
  { value: 'orbit', label: 'Orbit' },
  { value: 'list', label: 'List' },
];

function BodyList({
  bodies,
  selectedBodyId,
  onSelectBody,
}: {
  bodies: readonly CelestialBody[];
  selectedBodyId?: string | null;
  onSelectBody?: (b: CelestialBody) => void;
}) {
  return (
    <div className="grid w-full gap-1.5">
      {bodies.map((body) => (
        <BodyCard
          key={body.id}
          body={body}
          selected={body.id === selectedBodyId}
          onSelect={onSelectBody}
        />
      ))}
    </div>
  );
}

/**
 * StarSystemScreen — orbital hub at a star system (STAR_SYSTEM_HUB).
 * Shows system name + safety badge (once the system is scanned) and the celestial bodies either as a zoomable
 * Orbit View (default) or the vertical List View, switched by a top-right toggle.
 * CTA buttons (Continue Route, Open Star Chart, Back to Spaceport) are rendered via the
 * Screen's actionDock prop.
 */
export function StarSystemScreen({
  systemName,
  systemId = 'sol',
  originalSeed = 'sol-prime-001',
  systemSafety,
  bodies = SOL_BODIES,
  selectedBodyId,
  onSelectBody,
  deliveries = [],
  nameOf = (id) => id,
  onCompleteContract,
  probeLaunch,
}: StarSystemScreenProps) {
  const [view, setView] = useState<HubView>('orbit');
  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4">
      <div className="flex w-full items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {systemSafety ? <SafetyBadge safety={systemSafety} /> : null}
          <h2 className="text-lg font-bold text-foreground">{systemName}</h2>
        </div>
        <PillGroup
          value={view}
          onChange={(v) => v && setView(v as HubView)}
          options={VIEW_OPTIONS}
          className="flex-nowrap gap-1"
        />
      </div>
      {view === 'orbit' ? (
        <StarSystemOrbitView
          key={systemId}
          originalSeed={originalSeed}
          systemId={systemId}
          systemName={systemName}
          bodies={bodies}
          selectedBodyId={selectedBodyId}
          onSelectBody={onSelectBody}
        />
      ) : (
        <BodyList bodies={bodies} selectedBodyId={selectedBodyId} onSelectBody={onSelectBody} />
      )}
      {onCompleteContract ? (
        <ReadyDeliveryList items={deliveries} nameOf={nameOf} onComplete={onCompleteContract} />
      ) : null}
      {probeLaunch ? <ProbeLaunchPanel {...probeLaunch} /> : null}
    </div>
  );
}
