import type { MinigameKind } from '@/engine/minigames/minigame.types';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderDrawerPanel, type BottomDrawerTabData } from './drawerPanels';

const debugData = (onStart: (kind: MinigameKind) => void): BottomDrawerTabData => ({
  minigameDebug: {
    games: [
      {
        kind: 'SOLDIERING_CIRCUIT',
        title: 'Soldiering',
        tuned: false,
        params: [],
      },
    ],
    onSetParam: vi.fn(),
    onStart,
    onReset: vi.fn(),
    prepareExport: () => Promise.resolve(new File(['{}'], 'x.json')),
  },
});

describe('the Developer panel', () => {
  it('leaves the menu when a practice run starts', async () => {
    const onStart = vi.fn();
    const onCollapse = vi.fn();
    render(<>{renderDrawerPanel('debug', debugData(onStart), onCollapse)}</>);
    await userEvent.click(await screen.findByRole('button', { name: 'Practice Soldiering' }));
    expect(onStart).toHaveBeenCalledWith('SOLDIERING_CIRCUIT');
    expect(onCollapse).toHaveBeenCalledTimes(1);
  });
});
