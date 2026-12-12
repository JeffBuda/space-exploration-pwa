import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import { MINIGAME_UIS } from '@/minigames/ui.index';

describe('Core Ignition in the shell registry', () => {
  it('loads its screen from MINIGAME_UIS and opens on the briefing', async () => {
    const ui = MINIGAME_UIS.CORE_IGNITION;
    expect(ui).toBeDefined();
    const Container = ui?.Container;
    if (!Container) throw new Error('CORE_IGNITION has no container in MINIGAME_UIS');
    render(
      <Container
        kind="CORE_IGNITION"
        runKey="container::core-ignition::registry"
        dispatch={vi.fn<GameDispatch>()}
        bodyName=""
        safety="Safe"
      />
    );
    expect(await screen.findByRole('button', { name: 'Start Ignition' })).toBeInTheDocument();
  });
});
