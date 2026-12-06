import type { StarNode } from '@/engine/mapTypes';

export interface StarCoreCircleProps {
  node: StarNode;
  isCurrent: boolean;
  isSelected: boolean;
}

function coreColor(isCurrent: boolean, isSelected: boolean): string {
  if (isCurrent) return 'hsl(var(--color-success))';
  return isSelected ? 'hsl(var(--primary))' : 'hsl(var(--foreground))';
}

function coreRadius(isCurrent: boolean, isSelected: boolean): number {
  if (isCurrent) return 7.5;
  return isSelected ? 6.5 : 5.5;
}

/**
 * Renders the star core circle (current ship / selected stop / discovered node).
 * Known-but-unscanned systems (`isFrontier`) render hollow; scanned ones are solid.
 */
export function StarCoreCircle({ node, isCurrent, isSelected }: StarCoreCircleProps) {
  const color = coreColor(isCurrent, isSelected);
  const shown = node.isDiscovered || isCurrent || isSelected;
  const hollow = node.isFrontier && !isCurrent && !isSelected;
  const background = 'hsl(var(--background))';

  return (
    <circle
      r={coreRadius(isCurrent, isSelected)}
      fill={shown && !hollow ? color : background}
      stroke={shown ? color : background}
      strokeWidth="2"
    />
  );
}
