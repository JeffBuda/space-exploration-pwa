import { ActionButton } from '@/components/elements/ActionButton';
import type { GateId, GateThrows } from '../types';
import { gateLabel } from './circuitView';

interface GateSwitchesProps {
  readonly gates: readonly GateId[];
  readonly gateThrows: GateThrows;
  readonly disabled: boolean;
  readonly onToggle: (gate: GateId) => void;
}

/** The circuit's junctions, one button each: BUS A is the filled button. */
export function GateSwitches({ gates, gateThrows, disabled, onToggle }: GateSwitchesProps) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {gates.map((gate) => {
        const position = gateThrows[gate];
        return (
          <ActionButton
            key={gate}
            type="button"
            variant={position === 1 ? 'default' : 'secondary'}
            disabled={disabled}
            onClick={() => onToggle(gate)}
            className="h-auto min-h-11 flex-col items-start justify-center px-3 py-2 text-left"
          >
            <span className="font-mono text-xs font-bold">{gateLabel(gate, position)}</span>
            <span className="text-[11px] font-normal opacity-80">Tap to swing junction</span>
          </ActionButton>
        );
      })}
    </div>
  );
}
