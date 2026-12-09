import { ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import type { LanderThrust } from '@/minigames/mining-probe-lander/types';
import { cn } from '@/lib/utils';

export type ThrusterName = keyof LanderThrust;

export interface LanderThrustersProps {
  /** The thrusters held right now, used to light the pressed controls. */
  thrust: LanderThrust;
  disabled: boolean;
  onHold: (thruster: ThrusterName, held: boolean) => void;
}

interface ThrusterSpec {
  readonly name: ThrusterName;
  readonly label: string;
  readonly keys: string;
  readonly icon: typeof ArrowUp;
  readonly span: string;
}

const THRUSTERS: readonly ThrusterSpec[] = [
  { name: 'left', label: 'Left', keys: 'A / ←', icon: ArrowLeft, span: 'col-span-3' },
  { name: 'up', label: 'Main thrust', keys: 'W / ↑', icon: ArrowUp, span: 'col-span-6' },
  { name: 'right', label: 'Right', keys: 'D / →', icon: ArrowRight, span: 'col-span-3' },
];

interface ThrusterProps {
  spec: ThrusterSpec;
  active: boolean;
  disabled: boolean;
  onHold: LanderThrustersProps['onHold'];
}

function Thruster({ spec, active, disabled, onHold }: ThrusterProps) {
  const Icon = spec.icon;
  const release = () => {
    onHold(spec.name, false);
  };
  return (
    <ActionButton
      variant="secondary"
      disabled={disabled}
      aria-pressed={active}
      aria-label={`${spec.label} thruster (hold)`}
      className={cn(
        spec.span,
        'min-h-[52px] touch-none flex-col gap-0.5',
        active && 'border-primary text-primary'
      )}
      onPointerDown={() => {
        onHold(spec.name, true);
      }}
      onPointerUp={release}
      onPointerLeave={release}
      onPointerCancel={release}
      onContextMenu={(event) => {
        event.preventDefault();
      }}
    >
      <Icon className="h-5 w-5" aria-hidden="true" />
      <span className="font-mono text-xs font-bold tracking-wider uppercase">{spec.label}</span>
      <span className="hidden text-label opacity-70 sm:inline">[{spec.keys}]</span>
    </ActionButton>
  );
}

/** Hold-to-fire thruster pad for touch and pointer; the keyboard works too while flying. */
export function LanderThrusters({ thrust, disabled, onHold }: LanderThrustersProps) {
  return (
    <div className="grid w-full grid-cols-12 gap-2" role="group" aria-label="Thrusters">
      {THRUSTERS.map((spec) => (
        <Thruster
          key={spec.name}
          spec={spec}
          active={thrust[spec.name] === 1}
          disabled={disabled}
          onHold={onHold}
        />
      ))}
    </div>
  );
}
