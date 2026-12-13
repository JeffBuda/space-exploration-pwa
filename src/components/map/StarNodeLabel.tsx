import type { StarNode } from '@/engine/mapTypes';

/** Cumulative route energy spent to reach a route node, drawn under its name tag. */
export interface RouteNodeAnnotation {
  cumulativeEnergy: number;
  /** True once the cumulative cost exceeds the ship's current energy. */
  unaffordable: boolean;
}

export interface StarNodeLabelProps {
  node: StarNode;
  isCurrent: boolean;
  isSelected: boolean;
  /** Route annotation for this node, when it is a stop on the plotted route. */
  annotation?: RouteNodeAnnotation;
  /** Hide cumulative labels at low zoom (totals still render). Defaults to true. */
  showCumulative?: boolean;
  /** Total route energy · transit time caption; set only on the final route node. */
  totalsLabel?: string;
}

const NAME_Y = 20;
const LINE_STEP = 10;

interface LabelStyle {
  color: string;
  weight: string;
  badge: string | null;
  badgeColor: string;
}

function resolveLabelStyle(node: StarNode, isCurrent: boolean, isSelected: boolean): LabelStyle {
  const color = isCurrent
    ? 'hsl(var(--color-success))'
    : isSelected
      ? 'hsl(var(--primary))'
      : 'hsl(var(--foreground))';
  const badge = node.hasSpaceport ? '[PORT]' : node.isFrontier && !isCurrent ? '[FRONTIER]' : null;
  return {
    color,
    weight: isCurrent || isSelected ? 'bold' : 'normal',
    badge,
    badgeColor: node.hasSpaceport ? 'hsl(var(--primary))' : 'hsl(var(--color-warning))',
  };
}

function AnnotationLines(props: {
  badge: string | null;
  badgeColor: string;
  annotation?: RouteNodeAnnotation;
  showCumulative: boolean;
  totalsLabel?: string;
}) {
  const { badge, badgeColor, annotation, showCumulative, totalsLabel } = props;
  const showAnnotation = Boolean(annotation) && showCumulative;
  // Lines stack under the name: badge, then cumulative energy, then route totals.
  const badgeY = badge ? NAME_Y + LINE_STEP : NAME_Y;
  const cumulativeY = badgeY + LINE_STEP;
  const totalsY = (showAnnotation ? cumulativeY : badgeY) + LINE_STEP;
  return (
    <>
      {badge ? (
        <text y={badgeY} textAnchor="middle" fill={badgeColor} fontSize="7.5" className="font-mono">
          {badge}
        </text>
      ) : null}
      {showAnnotation && annotation ? (
        <text
          y={cumulativeY}
          textAnchor="middle"
          fill={annotation.unaffordable ? 'hsl(var(--color-danger))' : 'hsl(var(--color-warning))'}
          fontSize="8.5"
          className="font-mono"
        >
          {`${annotation.cumulativeEnergy} EN`}
        </text>
      ) : null}
      {totalsLabel ? (
        <text
          y={totalsY}
          textAnchor="middle"
          fill="hsl(var(--foreground))"
          fontSize="9"
          fontWeight="bold"
          className="font-mono"
        >
          {totalsLabel}
        </text>
      ) : null}
    </>
  );
}

/** Renders the star name, badge, and any route cost annotations stacked below it. */
export function StarNodeLabel({
  node,
  isCurrent,
  isSelected,
  annotation,
  showCumulative = true,
  totalsLabel,
}: StarNodeLabelProps) {
  const { color, weight, badge, badgeColor } = resolveLabelStyle(node, isCurrent, isSelected);
  return (
    <g
      className="star-map-label pointer-events-none"
      data-node-label="true"
      data-essential={isCurrent || isSelected}
    >
      <text y={NAME_Y} textAnchor="middle" fill={color} fontSize="10" fontWeight={weight}>
        {node.name}
      </text>
      <AnnotationLines
        badge={badge}
        badgeColor={badgeColor}
        annotation={annotation}
        showCumulative={showCumulative}
        totalsLabel={totalsLabel}
      />
    </g>
  );
}
