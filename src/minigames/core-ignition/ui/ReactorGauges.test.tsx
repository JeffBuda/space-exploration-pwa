import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { startGauges } from '../sim';
import { ReactorGauges } from './ReactorGauges';

describe('ReactorGauges target zones', () => {
  it('marks the plasma and density bands the player must hold, and no zone on the limit gauges', () => {
    render(<ReactorGauges gauges={startGauges()} />);
    const zones = screen.getAllByTestId('progress-zone');
    expect(zones).toHaveLength(2);
    expect(zones[0]).toHaveStyle({ left: '60%', width: '25%' });
    expect(zones[1]).toHaveStyle({ left: '55%', width: '25%' });
    expect(screen.getByText('Target 60-85%')).toBeInTheDocument();
    expect(screen.getByText('Target 55-80%')).toBeInTheDocument();
  });
});
