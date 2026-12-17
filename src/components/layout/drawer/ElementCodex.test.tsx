import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ElementCodex } from './ElementCodex';

describe('ElementCodex', () => {
  it('switches between the table and the list', async () => {
    render(<ElementCodex discoveredElementIds={[1]} />);
    expect(screen.getByTestId('codex-table')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'List' }));
    expect(screen.queryByTestId('codex-table')).not.toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Elements' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Table' }));
    expect(screen.getByTestId('codex-table')).toBeInTheDocument();
  });

  it('zooms the table, opens a cell and shows its hint in the sheet', async () => {
    render(
      <ElementCodex
        discoveredElementIds={[1]}
        hintedElementIds={[2]}
        hintSources={{ 2: { systemName: 'Kepler', energyCost: 4 } }}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Zoom in to explore' }));
    await userEvent.click(screen.getByRole('button', { name: 'Helium (He), hinted' }));
    expect(screen.getByRole('dialog', { name: 'Helium (He)' })).toBeInTheDocument();
    expect(screen.getByText('Hinted in Kepler · 4 EN')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens a list row in the same sheet', async () => {
    render(<ElementCodex discoveredElementIds={[1]} />);
    await userEvent.click(screen.getByRole('radio', { name: 'List' }));
    await userEvent.click(screen.getByRole('button', { name: /Hydrogen/ }));
    expect(screen.getByRole('dialog', { name: 'Hydrogen (H)' })).toBeInTheDocument();
    expect(within(screen.getByRole('dialog')).getByText('Discovered')).toBeInTheDocument();
  });
});
