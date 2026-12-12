import { StatusBadge, type StatusTone } from '@/components/elements/StatusBadge';
import { FAULT_NODE, SINK_NODE } from '../constants';

function nodeTone(node: string): StatusTone {
  if (node === FAULT_NODE) return 'danger';
  if (node === SINK_NODE) return 'success';
  return 'neutral';
}

/** The nodes the signal reaches from SRC, coloured by what they are. */
export function EnergizedNodes({ nodes }: { readonly nodes: readonly string[] }) {
  return (
    <section aria-label="Energized nodes" className="flex flex-wrap gap-1.5">
      {nodes.map((node) => (
        <StatusBadge key={node} tone={nodeTone(node)}>
          {node}
        </StatusBadge>
      ))}
    </section>
  );
}
