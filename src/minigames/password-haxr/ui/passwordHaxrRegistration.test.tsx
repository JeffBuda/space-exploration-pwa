import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createFakeFrames } from '@/test/fakeFrames';
import { MINIGAME_UIS } from '../../ui.index';

describe('Password Haxr in the game list', () => {
  const ui = MINIGAME_UIS.PASSWORD_HAXR;

  it('loads its screen on first open, on the briefing', async () => {
    if (!ui) throw new Error('PASSWORD_HAXR has no entry in MINIGAME_UIS');
    render(
      <ui.Container
        kind="PASSWORD_HAXR"
        runKey="registration::1"
        dispatch={vi.fn()}
        frames={createFakeFrames()}
        bodyName=""
        safety="Safe"
      />
    );
    expect(await screen.findByRole('button', { name: 'Start Breach' })).toBeInTheDocument();
  });

  it('loads its dock with the d100 alternative', async () => {
    if (!ui) throw new Error('PASSWORD_HAXR has no entry in MINIGAME_UIS');
    render(<ui.Dock onAcceptD100Roll={vi.fn()} onAbort={vi.fn()} />);
    expect(await screen.findByRole('button', { name: /Roll d100 instead/ })).toBeInTheDocument();
  });
});
