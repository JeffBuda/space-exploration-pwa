import type { ParamSpec } from '@/engine/minigames/params';
import { SOLDIERING_CIRCUIT } from './constants';

export const SOLDIERING_CIRCUIT_PARAMS: readonly ParamSpec[] = [
  {
    id: 'gateCount',
    label: 'Junctions',
    unit: 'gates',
    min: SOLDIERING_CIRCUIT.MIN_GATES,
    max: SOLDIERING_CIRCUIT.MAX_GATES,
    default: SOLDIERING_CIRCUIT.DEFAULT_GATES,
    effect: 'More junctions make a longer route with more ways to fault.',
  },
  {
    id: 'durationSeconds',
    label: 'Routing window',
    unit: 's',
    min: SOLDIERING_CIRCUIT.DURATION_SECONDS.MIN,
    max: SOLDIERING_CIRCUIT.DURATION_SECONDS.MAX,
    default: SOLDIERING_CIRCUIT.DURATION_SECONDS.DEFAULT,
    effect: 'A higher value gives more time to swing the junctions into a route.',
  },
];
