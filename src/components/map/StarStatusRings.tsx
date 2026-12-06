import type { StarNode } from '@/engine/mapTypes';

export interface StarStatusRingsProps {
  node: StarNode;
  isCurrent: boolean;
  isInspected: boolean;
}

/**
 * Renders aura / inspection / spaceport / frontier rings around a star.
 * `node.isFrontier` means "known but neither visited nor scanned": a dashed amber
 * ring marks such systems. The current system never shows it.
 */
export function StarStatusRings({ node, isCurrent, isInspected }: StarStatusRingsProps) {
  return (
    <>
      {isCurrent ? <circle r="18" fill="hsl(var(--color-success))" opacity="0.22" /> : null}
      {isInspected ? (
        <circle r="17" fill="none" stroke="hsl(var(--primary))" strokeWidth="1.75" />
      ) : null}
      {node.hasSpaceport ? (
        <circle
          r="11"
          fill="none"
          stroke="hsl(var(--primary))"
          strokeWidth="1.25"
          strokeOpacity="0.85"
        />
      ) : null}
      {node.isFrontier && !isCurrent ? (
        <circle
          r="13.5"
          fill="none"
          stroke="hsl(var(--color-warning))"
          strokeWidth="1.5"
          strokeDasharray="3 2"
        />
      ) : null}
    </>
  );
}
