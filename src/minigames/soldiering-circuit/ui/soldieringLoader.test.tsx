import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MINIGAME_UIS } from '@/minigames/ui.index';

describe('Soldiering screen registration', () => {
  it('loads its dock from the registry when first opened', async () => {
    const Dock = MINIGAME_UIS.SOLDIERING_CIRCUIT?.Dock ?? (() => null);
    render(<Dock onAcceptD100Roll={vi.fn()} onAbort={vi.fn()} />);
    expect(await screen.findByRole('button', { name: /Roll d100 instead/ })).toBeInTheDocument();
  });
});
