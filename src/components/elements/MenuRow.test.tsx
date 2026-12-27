import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Gamepad2 } from 'lucide-react';
import { MenuRow } from './MenuRow';

describe('MenuRow', () => {
  it('fires onClick and names the row "Title. Subtitle"', async () => {
    const onClick = vi.fn();
    render(
      <MenuRow
        icon={<Gamepad2 />}
        title="Game"
        subtitle="Save data and a fresh start"
        onClick={onClick}
      />
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Game. Save data and a fresh start' })
    );
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('reports disclosure state through aria-expanded and aria-controls', () => {
    const { rerender } = render(
      <MenuRow
        title="Mining Probe Lander"
        expanded={false}
        ariaControls="params-1"
        onClick={vi.fn()}
      />
    );
    const row = screen.getByRole('button', { name: 'Mining Probe Lander' });
    expect(row).toHaveAttribute('aria-expanded', 'false');
    expect(row).toHaveAttribute('aria-controls', 'params-1');
    rerender(
      <MenuRow title="Mining Probe Lander" expanded ariaControls="params-1" onClick={vi.fn()} />
    );
    expect(screen.getByRole('button', { name: 'Mining Probe Lander' })).toHaveAttribute(
      'aria-expanded',
      'true'
    );
  });

  it('marks the title as UX-critical, intentionally truncated content', () => {
    render(<MenuRow title="Game" subtitle="Save data" onClick={vi.fn()} />);
    expect(screen.getByText('Game')).toHaveAttribute('data-ux-critical');
    expect(screen.getByText('Game')).toHaveAttribute('data-ux-truncated');
  });

  it('shows a third detail line and reads it in the accessible name', () => {
    render(<MenuRow title="Aldrin-1" subtitle="In flight" detail="2 systems · 5 bodies" />);
    expect(screen.getByText('2 systems · 5 bodies')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Aldrin-1. In flight. 2 systems · 5 bodies' })
    ).toBeInTheDocument();
  });
});
