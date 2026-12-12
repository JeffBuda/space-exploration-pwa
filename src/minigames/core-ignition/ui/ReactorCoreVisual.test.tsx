import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MINIGAME } from '@/engine/constants';
import { coreIgnitionConfigFor } from '../config';
import { CORE_IGNITION_SIM } from '../sim';
import type { CoreIgnitionSimState, Gauges } from '../types';
import { ReactorCoreVisual } from './ReactorCoreVisual';

const UNITS = MINIGAME.STEPS_PER_SECOND;
const config = coreIgnitionConfigFor('core-ignition-visual-test');
const initial = CORE_IGNITION_SIM.init(config);

function withState(patch: Partial<CoreIgnitionSimState>): CoreIgnitionSimState {
  return { ...initial, ...patch };
}

function lockedGauges(): Gauges {
  return {
    plasmaTemp: 720 * UNITS,
    fuelDensity: 650 * UNITS,
    wallPressure: 300 * UNITS,
    coilHeat: 200 * UNITS,
  };
}

describe('ReactorCoreVisual', () => {
  it('reads the Q-factor and the status of a cold start', () => {
    render(<ReactorCoreVisual config={config} state={initial} />);
    expect(screen.getByText('Q 0.77')).toBeInTheDocument();
    expect(screen.getByText('SUB-CRITICAL')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Tokamak fusion reactor core' })).toBeInTheDocument();
  });

  it('shows a net-positive reactor once its Q reaches 1.00', () => {
    render(
      <ReactorCoreVisual
        config={config}
        state={withState({ gauges: lockedGauges(), burnSteps: 60 })}
      />
    );
    expect(screen.getByText('Q 1.80')).toBeInTheDocument();
    expect(screen.getByText('NET-POSITIVE')).toBeInTheDocument();
    expect(screen.getByText('1.0s / 5.0s')).toBeInTheDocument();
  });

  it('turns the coils from the engine step, so the same step always draws the same frame', () => {
    const { container, rerender } = render(
      <ReactorCoreVisual config={config} state={withState({ step: 0 })} />
    );
    expect(container.querySelector('rect')?.getAttribute('transform')).toBe('rotate(0 60 60)');
    rerender(<ReactorCoreVisual config={config} state={withState({ step: UNITS })} />);
    expect(container.querySelector('rect')?.getAttribute('transform')).toBe('rotate(28 60 60)');
  });
});
