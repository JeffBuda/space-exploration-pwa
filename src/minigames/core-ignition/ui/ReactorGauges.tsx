import { ProgressMeter, type ProgressZone } from '@/components/elements/ProgressMeter';
import { StatusBadge } from '@/components/elements/StatusBadge';
import type { CoreIgnitionConfig, Gauges } from '../types';
import {
  GAUGE_SPECS,
  gaugePercent,
  gaugeSpecsFor,
  type GaugeRule,
  type GaugeSpec,
} from './reactorView';
import { gaugeTone } from './reactorTone';

/** A band gauge is a target the player must hold; a limit gauge is only a line to stay under. */
function targetZone(rule: GaugeRule): ProgressZone | undefined {
  return rule.kind === 'band' ? { from: rule.min, to: rule.max } : undefined;
}

interface GaugeRowProps {
  readonly index: number;
  readonly spec: GaugeSpec;
  readonly percent: number;
}

function GaugeRow({ index, spec, percent }: GaugeRowProps) {
  const tone = gaugeTone(spec.rule, percent);
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-lg border border-border/80 bg-background/60 px-2 py-1.5">
      <div className="flex items-center justify-between gap-1">
        <div className="flex min-w-0 items-center gap-1">
          <span className="font-mono text-xs text-muted-foreground">{index}.</span>
          <span className="truncate text-xs font-bold tracking-wide text-foreground uppercase">
            {spec.name}
          </span>
        </div>
        <span className="shrink-0 font-mono text-xs font-bold text-foreground tabular-nums">
          {percent}%
        </span>
      </div>
      <StatusBadge tone={tone} compact className="self-start">
        {spec.limit}
      </StatusBadge>
      <ProgressMeter
        value={percent}
        ariaLabel={spec.name}
        tone={tone}
        zone={targetZone(spec.rule)}
      />
    </div>
  );
}

/** The four competing reactor gauges, each with its target band or limit and its status color. */
export function ReactorGauges({
  gauges,
  config,
}: {
  readonly gauges: Gauges;
  readonly config?: CoreIgnitionConfig;
}) {
  const specs = config ? gaugeSpecsFor(config.tempBand, config.densityBand) : GAUGE_SPECS;
  return (
    <section
      aria-label="Reactor gauges"
      className="grid grid-cols-2 gap-1.5 rounded-xl border border-border bg-card p-1.5"
    >
      {specs.map((spec, position) => (
        <GaugeRow
          key={spec.key}
          index={position + 1}
          spec={spec}
          percent={gaugePercent(gauges[spec.key])}
        />
      ))}
    </section>
  );
}
