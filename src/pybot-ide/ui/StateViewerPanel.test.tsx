import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createIdlePyBot } from '@/pybot/runner';
import { createSeedGameState, DEFAULT_SEED, scriptViewSnapshot } from '../sim/session';
import { EngineTruthPanel, ScriptViewPanel } from './StateViewerPanel';

describe('state viewer panels', () => {
  it('hides unrevealed nodes from the script view and shows them in the engine truth', () => {
    const state = createSeedGameState(DEFAULT_SEED);
    const revealed = new Set(state.revealedNodeIds);
    const hiddenNode = Object.keys(state.universeNodes).find((id) => !revealed.has(id));
    expect(hiddenNode).toBeDefined();

    render(
      <>
        <ScriptViewPanel scriptView={scriptViewSnapshot(state, createIdlePyBot(0))} />
        <EngineTruthPanel gameState={state} />
      </>
    );

    const scriptJson = screen.getByLabelText('Script view JSON').textContent ?? '';
    const truthJson = screen.getByLabelText('Engine truth JSON').textContent ?? '';
    expect(scriptJson).not.toContain(`"${hiddenNode ?? ''}"`);
    expect(truthJson).toContain(`"${hiddenNode ?? ''}"`);
  });
});
