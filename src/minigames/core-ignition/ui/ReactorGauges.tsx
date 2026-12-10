import { ProgressMeter } from '@/components/elements/ProgressMeter';
import type { Gauges } from '../types';
import { gaugePercent } from './reactorView';

const GAUGES: readonly { readonly key: keyof Gauges; readonly label: string }[] = [
  { key: 'plasmaTemp', label: 'Plasma temperature (target 60%–85%)' },
  { key: 'fuelDensity', label: 'Fuel density (target 55%–80%)' },
  { key: 'wallPressure', label: 'Wall pressure (breach at 100%)' },
  { key: 'coilHeat', label: 'Coil thermal load (quench at 100%)' },
];

/** The four competing reactor gauges, one card each. */
export function ReactorGauges({ gauges }: { readonly gauges: Gauges }) {
  return (
    <div className="flex flex-col gap-2">
      {GAUGES.map((gauge) => (
        <div key={gauge.key} className="rounded-lg border border-border bg-card p-3">
          <ProgressMeter value={gaugePercent(gauges[gauge.key])} label={gauge.label} showValue />
        </div>
      ))}
    </div>
  );
}
