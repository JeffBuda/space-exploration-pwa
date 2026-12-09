import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MapLensPills } from './MapLensPills';

describe('MapLensPills', () => {
  it('offers the four lenses and marks the active one', () => {
    render(<MapLensPills lens="risk" onLensChange={() => undefined} />);
    const group = screen.getByLabelText('Map lens');
    expect(group).toBeInTheDocument();
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual([
      'Route',
      '★ Codex',
      '☠ Risk',
      'Ports',
    ]);
    expect(screen.getByRole('radio', { name: '☠ Risk' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Route' })).not.toBeChecked();
  });

  it('switches lens on tap and ignores a tap on the active lens', async () => {
    const onLensChange = vi.fn();
    render(<MapLensPills lens="route" onLensChange={onLensChange} />);
    await userEvent.click(screen.getByRole('radio', { name: 'Ports' }));
    expect(onLensChange).toHaveBeenCalledWith('ports');
    onLensChange.mockClear();
    await userEvent.click(screen.getByRole('radio', { name: 'Route' }));
    expect(onLensChange).not.toHaveBeenCalled();
  });
});
