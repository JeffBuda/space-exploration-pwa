import { PillGroup } from '@/components/elements/InputControls';
import { MAP_LENS_OPTIONS, parseMapLens, type MapLens } from '@/lib/mapLens';

export interface MapLensPillsProps {
  lens: MapLens;
  onLensChange: (lens: MapLens) => void;
}

/** Route / ★ Codex / ☠ Risk / Ports: one lens is always on, so a second tap never clears it. */
export function MapLensPills({ lens, onLensChange }: MapLensPillsProps) {
  return (
    <PillGroup
      ariaLabel="Map lens"
      value={lens}
      options={[...MAP_LENS_OPTIONS]}
      onChange={(value) => {
        const next = parseMapLens(value);
        if (next) onLensChange(next);
      }}
      className="flex-nowrap gap-1.5"
      itemClassName="flex-1 px-2"
    />
  );
}
