import type { StarNode } from '@/engine/mapTypes';

export interface StarNodeLabelProps {
  node: StarNode;
  isCurrent: boolean;
  isSelected: boolean;
  /** Show the PORT / FRONTIER tags under the name (hidden when zoomed far out). */
  showDetails?: boolean;
}

/** The small mono tag under a star's name, or null when it has none. */
function StarNodeBadge({ node, isCurrent }: { node: StarNode; isCurrent: boolean }) {
  if (node.hasSpaceport) {
    return (
      <text
        y="30"
        textAnchor="middle"
        fill="hsl(var(--primary))"
        fontSize="7.5"
        className="font-mono"
      >
        [PORT]
      </text>
    );
  }
  if (node.isFrontier && !isCurrent) {
    return (
      <text
        y="30"
        textAnchor="middle"
        fill="hsl(var(--color-warning))"
        fontSize="7.5"
        className="font-mono"
      >
        [FRONTIER]
      </text>
    );
  }
  return null;
}

/** Renders the star name and badges (PORT / FRONTIER). */
export function StarNodeLabel({
  node,
  isCurrent,
  isSelected,
  showDetails = true,
}: StarNodeLabelProps) {
  const color = isCurrent
    ? 'hsl(var(--color-success))'
    : isSelected
      ? 'hsl(var(--primary))'
      : 'hsl(var(--foreground))';
  const weight = isCurrent || isSelected ? 'bold' : 'normal';

  return (
    <g className="pointer-events-none">
      <text y="20" textAnchor="middle" fill={color} fontSize="10" fontWeight={weight}>
        {node.name}
      </text>
      {showDetails ? <StarNodeBadge node={node} isCurrent={isCurrent} /> : null}
    </g>
  );
}
