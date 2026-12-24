import type { ElementKnowledge } from '@/lib/mapDetail';
import {
  READOUT_FONT_PX,
  READOUT_LINE_PX,
  type ReadoutBlock,
  type ReadoutToken,
} from '@/lib/mapReadoutText';

const TOKEN_FILL: Record<ElementKnowledge, string> = {
  held: 'hsl(var(--color-success))',
  discovered: 'hsl(var(--foreground))',
  undiscovered: 'hsl(var(--muted-foreground))',
};

function Token({ token }: { token: ReadoutToken }) {
  return (
    <tspan
      fill={TOKEN_FILL[token.knowledge]}
      fontWeight={token.knowledge === 'held' ? 700 : 400}
      fontStyle={token.knowledge === 'undiscovered' ? 'italic' : undefined}
      data-knowledge={token.knowledge}
    >
      {token.text}{' '}
    </tspan>
  );
}

/** Halo so the text stays readable over rings, lanes and body art. */
const HALO = {
  paintOrder: 'stroke',
  stroke: 'hsl(var(--background))',
  strokeWidth: 3,
  strokeLinejoin: 'round',
} as const;

function elementRows(block: ReadoutBlock) {
  const first = 1 + (block.warning ? 1 : 0) + (block.colony ? 1 : 0);
  const rows = block.rows.length === 0 && block.truncated ? [[]] : block.rows;
  return rows.map((row, i) => (
    <text key={`row-${i}`} y={READOUT_LINE_PX * (first + i)} {...HALO}>
      {row.map((token) => (
        <Token key={token.text} token={token} />
      ))}
      {block.truncated && i === rows.length - 1 ? (
        <tspan fill="hsl(var(--muted-foreground))">…</tspan>
      ) : null}
    </text>
  ));
}

export interface MapReadoutTextProps {
  block: ReadoutBlock;
  testId: string;
  /** Screen position of the first line's baseline, centred horizontally. */
  x: number;
  y: number;
}

/** Crisp screen-space text: title, optional red warning, then the element tokens and an ellipsis. */
export function MapReadoutText({ block, testId, x, y }: MapReadoutTextProps) {
  const lines = [
    <text key="title" y={0} fill="hsl(var(--foreground))" fontWeight={600} {...HALO}>
      {block.title}
    </text>,
    block.warning ? (
      <text
        key="warning"
        y={READOUT_LINE_PX}
        fill="hsl(var(--destructive))"
        fontWeight={600}
        {...HALO}
      >
        {block.warning}
      </text>
    ) : null,
    block.colony ? (
      <text
        key="colony"
        y={READOUT_LINE_PX * (block.warning ? 2 : 1)}
        fill="hsl(var(--color-success))"
        fontWeight={600}
        data-testid="map-colony-readout"
        {...HALO}
      >
        {block.colony}
      </text>
    ) : null,
    ...elementRows(block),
  ];
  return (
    <g
      data-testid={testId}
      transform={`translate(${x}, ${y})`}
      textAnchor="middle"
      fontSize={READOUT_FONT_PX}
      className="pointer-events-none font-mono"
    >
      {lines}
    </g>
  );
}
