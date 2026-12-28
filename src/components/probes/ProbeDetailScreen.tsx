import { ArrowLeft, Crosshair } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { FactList } from '@/components/elements/FactList';
import { StatusBadge, type StatusTone } from '@/components/elements/StatusBadge';
import type { ProbeDetailView, ProbeRowStatus } from '@/lib/probeFleetView';
import { FindingsSection, LogSection, RouteSection } from './ProbeDetailParts';

const STATUS_TONE: Readonly<Record<ProbeRowStatus, StatusTone>> = {
  flying: 'success',
  faulted: 'caution',
  lost: 'neutral',
};

/** The drawer's scroller keeps its offset when the list gives way to a probe: start at the top. */
function scrollToTop(element: HTMLElement | null) {
  element?.scrollIntoView({ block: 'start' });
}

export interface ProbeDetailScreenProps {
  detail: ProbeDetailView;
  onBack: () => void;
  onJump: (probeId: string) => void;
}

/**
 * One probe in full: its status and facts, what it found, the route it flew and its own log,
 * with a button that centres the Star Map on it.
 */
export function ProbeDetailScreen({ detail, onBack, onJump }: ProbeDetailScreenProps) {
  return (
    <div ref={scrollToTop} className="space-y-3 p-2" data-testid="probe-detail">
      <ActionButton variant="ghost" className="justify-start px-1" onClick={onBack}>
        <ArrowLeft className="mr-2 h-4 w-4" /> Probes
      </ActionButton>
      <header className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-foreground">{detail.name}</h2>
        <StatusBadge tone={STATUS_TONE[detail.status]}>{detail.statusLabel}</StatusBadge>
      </header>
      <ActionButton variant="secondary" className="w-full" onClick={() => onJump(detail.id)}>
        <Crosshair className="mr-2 h-4 w-4" /> {detail.jumpLabel}
      </ActionButton>
      <FactList facts={detail.facts} ariaLabel={`${detail.name} facts`} />
      <FindingsSection detail={detail} />
      <RouteSection route={detail.route} />
      <LogSection logs={detail.logs} />
    </div>
  );
}
