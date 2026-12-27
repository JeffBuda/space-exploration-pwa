import type { ProbesTabView } from '@/lib/probeFleetView';
import { ProbeDetailScreen } from './ProbeDetailScreen';
import { ProbeLaunchPanel } from './ProbeLaunchPanel';
import { ProbeList } from './ProbeList';

/** Comms ▸ Probes: the launch card and the fleet list, or one probe's detail screen. */
export function ProbesTab({ launch, rows, detail, onSelect, onJump }: ProbesTabView) {
  if (detail !== null) {
    return <ProbeDetailScreen detail={detail} onBack={() => onSelect(null)} onJump={onJump} />;
  }
  const hasProbe = Object.values(launch.owned).some((count) => count > 0);
  return (
    <div className="space-y-3 p-2" data-testid="probes-tab">
      <ProbeLaunchPanel {...launch} defaultOpen={hasProbe} />
      <ProbeList rows={rows} onOpen={onSelect} />
    </div>
  );
}
