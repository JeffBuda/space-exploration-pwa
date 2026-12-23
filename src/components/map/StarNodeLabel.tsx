import type { MapNodeTag, MapTagTone } from '@/lib/mapNodeTags';
import type { StarNode } from '@/engine/mapTypes';

/** Screen-px font size. At the 0.9x minimum glyph scale it still renders at 12px or more. */
export const MAP_LABEL_FONT_PX = 13.4;

/** A sky-coloured outline behind the text keeps a name readable where a lane passes under it. */
const LABEL_OUTLINE = {
  stroke: 'hsl(var(--space))',
  strokeWidth: 3,
  strokeLinejoin: 'round',
  paintOrder: 'stroke',
} as const;

const TAG_COLOR: Record<MapTagTone, string> = {
  codex: 'hsl(var(--color-warning))',
  port: 'hsl(var(--primary))',
  unscanned: 'hsl(var(--muted-foreground))',
};

export interface StarNodeLabelProps {
  node: StarNode;
  isCurrent: boolean;
  isSelected: boolean;
  /** On the picked contract's route: the name stays readable at any zoom. */
  onFocusPath?: boolean;
  tag: MapNodeTag | null;
}

/** The star name with its one-line tag (★ symbols, PORT or unscanned) below it. */
export function StarNodeLabel({
  node,
  isCurrent,
  isSelected,
  onFocusPath = false,
  tag,
}: StarNodeLabelProps) {
  const color = isCurrent
    ? 'hsl(var(--color-success))'
    : isSelected
      ? 'hsl(var(--primary))'
      : 'hsl(var(--foreground))';
  const weight = isCurrent || isSelected ? 'bold' : 'normal';

  return (
    <g
      className="star-map-label pointer-events-none"
      data-node-label="true"
      data-essential={isCurrent || isSelected || onFocusPath}
    >
      <text
        y="22"
        textAnchor="middle"
        fill={color}
        fontSize={MAP_LABEL_FONT_PX}
        fontWeight={weight}
        {...LABEL_OUTLINE}
      >
        {node.name}
      </text>
      {tag ? (
        <text
          y="38"
          textAnchor="middle"
          fill={TAG_COLOR[tag.tone]}
          fontSize={MAP_LABEL_FONT_PX}
          className="font-mono"
          {...LABEL_OUTLINE}
        >
          {tag.text}
        </text>
      ) : null}
    </g>
  );
}
