import { useCallback, useEffect, useRef, useState } from 'react';
import type { LanderThrust } from '@/minigames/mining-probe-lander/types';
import { lookup } from '@/lib/records';

type ThrusterName = keyof LanderThrust;
type Held = Readonly<Record<ThrusterName, boolean>>;

const NONE: Held = { left: false, right: false, up: false };
const IDLE: LanderThrust = { left: 0, right: 0, up: 0 };

const KEY_THRUSTERS: Readonly<Record<string, ThrusterName>> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'up',
  KeyW: 'up',
  Space: 'up',
};

const flag = (held: boolean): number => (held ? 1 : 0);

export interface LanderControls {
  /** The thrusters held right now (keyboard and touch combined). */
  readonly thrust: LanderThrust;
  /** Presses or releases one thruster from a pointer. */
  readonly hold: (thruster: ThrusterName, held: boolean) => void;
}

/**
 * Keyboard and pointer holds merged into the thrust the sim should fly with. Each change is
 * logged once through `input`; releasing everything when `enabled` ends keeps no thruster stuck.
 */
export function useLanderControls(
  input: (raw: readonly number[]) => void,
  enabled: boolean
): LanderControls {
  const [thrust, setThrust] = useState<LanderThrust>(IDLE);
  const keys = useRef<Held>(NONE);
  const pointer = useRef<Held>(NONE);
  const sent = useRef<LanderThrust>(IDLE);

  const publish = useCallback(() => {
    const merged: LanderThrust = {
      left: flag(keys.current.left || pointer.current.left),
      right: flag(keys.current.right || pointer.current.right),
      up: flag(keys.current.up || pointer.current.up),
    };
    const last = sent.current;
    if (merged.left === last.left && merged.right === last.right && merged.up === last.up) return;
    sent.current = merged;
    setThrust(merged);
    input([merged.left, merged.right, merged.up]);
  }, [input]);

  useEffect(() => {
    if (!enabled) return undefined;
    const onKey = (held: boolean) => (event: KeyboardEvent) => {
      const thruster = lookup(KEY_THRUSTERS, event.code);
      if (!thruster) return;
      event.preventDefault();
      keys.current = { ...keys.current, [thruster]: held };
      publish();
    };
    const down = onKey(true);
    const up = onKey(false);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      keys.current = NONE;
      pointer.current = NONE;
      publish();
    };
  }, [enabled, publish]);

  const hold = useCallback(
    (thruster: ThrusterName, held: boolean) => {
      pointer.current = { ...pointer.current, [thruster]: held };
      publish();
    },
    [publish]
  );
  return { thrust, hold };
}
