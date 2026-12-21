import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createIdlePyBot } from '@/pybot/runner';
import { createSeedGameState, DEFAULT_SEED, scriptViewSnapshot } from '../sim/session';
import { StateViewerPanel } from './StateViewerPanel';

describe('StateViewerPanel', () => {
  it('renders both read-only panes with the required labels and hides unrevealed nodes from script view', () => {
    const state = createSeedGameState(DEFAULT_SEED);
    const revealed = new Set(state.revealedNodeIds);
    const hiddenNode = Object.keys(state.universeNodes).find((id) => !revealed.has(id));
    expect(hiddenNode).toBeDefined();

    render(
      <StateViewerPanel
        scriptView={scriptViewSnapshot(state, createIdlePyBot(0))}
        gameState={state}
      />
    );

    const scriptPane = screen.getByRole('region', { name: 'What the script sees' });
    const truthPane = screen.getByRole('region', { name: 'Engine truth' });

    expect(within(scriptPane).getByText('What the script sees')).toBeInTheDocument();
    expect(within(truthPane).getByText('Engine truth')).toBeInTheDocument();
    expect(within(truthPane).getByText('scripts cannot see this')).toBeInTheDocument();

    const scriptJson = within(scriptPane).getByLabelText('Script view JSON').textContent ?? '';
    const truthJson = within(truthPane).getByLabelText('Engine truth JSON').textContent ?? '';
    expect(scriptJson).not.toContain(`"${hiddenNode ?? ''}"`);
    expect(truthJson).toContain(`"${hiddenNode ?? ''}"`);
  });
});
