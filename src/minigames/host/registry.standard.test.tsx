import { type ReactElement, type ReactNode } from 'react';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import type { MinigameKind, PendingMinigameResult } from '@/engine/minigames/minigame.types';
import { MINIGAME_DEFS } from '@/minigames';
import { MINIGAME_UIS, preloadMinigameUis } from '@/minigames/ui.index';
import { MinigameStageShell, type StageChromeRenderer } from './MinigameStageShell';
import type { MinigameContainerProps, MinigameUi } from './hostTypes';
import { lookup } from '@/lib/records';
import { createFakeFrames } from '@/test/fakeFrames';

/**
 * The three-stage standard, locked in over every registered game (T8): non-empty instructions,
 * a won/lost summary of at most three lines, and the shared stage shell mounting Instructions
 * (full chrome, Play + Flip a Quark), Playing (chromeless, no stage CTAs) and Results (full
 * chrome, OK acknowledging the held result) for the game's real UI.
 */

const kinds = Object.keys(MINIGAME_DEFS);

type Binding = (typeof MINIGAME_DEFS)[MinigameKind];

function uiFor(kind: string): MinigameUi {
  const ui = lookup(MINIGAME_UIS, kind);
  if (!ui) throw new Error(`no MINIGAME_UIS entry for ${kind}`);
  return ui;
}

function bindingFor(kind: string): Binding {
  const binding = lookup(MINIGAME_DEFS, kind);
  if (!binding) throw new Error(`no binding for ${kind}`);
  return binding;
}

/** A held win built the way the engine builds it: verdict plus the played final state. */
function heldWon(binding: Binding): PendingMinigameResult {
  const key = `standard::${binding.kind}::1`;
  const log = binding.solve(key);
  const verdict = binding.judge(key, log);
  return {
    result: { kind: binding.kind, context: '', won: verdict.won, finalMode: verdict.finalMode },
    outcome: { key, finalState: binding.finalStateFor(key, log) },
  };
}

/** A held idle loss; like the engine, a loss carries no final state. */
function heldLost(binding: Binding): PendingMinigameResult {
  const key = `standard::${binding.kind}::1`;
  const verdict = binding.judge(key, { steps: binding.maxSteps, events: [] });
  return {
    result: { kind: binding.kind, context: '', won: verdict.won, finalMode: verdict.finalMode },
    outcome: { key },
  };
}

function expectSummaryLines(lines: readonly string[], min: number): void {
  expect(lines.length).toBeGreaterThanOrEqual(min);
  expect(lines.length).toBeLessThanOrEqual(3);
  for (const line of lines) expect(line.trim().length, line).toBeGreaterThan(0);
}

const renderChrome: StageChromeRenderer = (chrome, content: ReactNode, dock?: ReactNode) => (
  <div data-chrome={chrome}>
    {content}
    {dock}
  </div>
);

function containerFor(kind: string, dispatch: ReturnType<typeof vi.fn<GameDispatch>>) {
  const container: MinigameContainerProps = {
    kind,
    runKey: `standard::${kind}::1`,
    dispatch,
    frames: createFakeFrames(),
    bodyName: '',
    safety: 'Safe',
  };
  return container;
}

/** Renders inside an async act scope so a suspending lazy UI resolves into its content. */
async function renderStageShell(node: ReactElement): Promise<void> {
  await act(async () => {
    render(node);
    await Promise.resolve();
  });
}

beforeAll(async () => {
  await preloadMinigameUis();
});

describe('the three-stage standard over every registered game', () => {
  it.each(kinds)('%s summarizes win and loss in at most three lines', (kind) => {
    const ui = uiFor(kind);
    const binding = bindingFor(kind);
    expectSummaryLines(ui.summarizeHeld(heldWon(binding), ''), 1);
    expectSummaryLines(ui.summarizeHeld(heldLost(binding), ''), 0);
  });

  it.each(kinds)(
    '%s mounts Instructions then chromeless Playing in the stage shell',
    async (kind) => {
      const ui = uiFor(kind);
      const dispatch = vi.fn<GameDispatch>();
      await renderStageShell(
        <MinigameStageShell
          ui={ui}
          container={containerFor(kind, dispatch)}
          pendingResult={null}
          lastAssist={null}
          renderChrome={renderChrome}
        />
      );
      const instructions = await screen.findByTestId('minigame-instructions');
      expect(instructions, kind).toBeInTheDocument();
      expect(
        within(instructions).getByRole('heading').textContent?.trim().length,
        kind
      ).toBeGreaterThan(0);
      const bodyLines = within(instructions).getAllByRole('paragraph');
      expect(bodyLines.length, kind).toBeGreaterThan(0);
      for (const line of bodyLines) {
        expect(line.textContent?.trim().length, kind).toBeGreaterThan(0);
      }
      expect(document.querySelector('[data-chrome="full"]'), kind).not.toBeNull();
      const flip = screen.getByRole('button', { name: /Flip a Quark/ });
      await userEvent.click(flip);
      expect(dispatch, kind).toHaveBeenCalledWith({ type: 'MINIGAME_ASSIST' });
      await userEvent.click(screen.getByRole('button', { name: 'Play' }));
      expect(document.querySelector('[data-chrome="none"]'), kind).not.toBeNull();
      expect(screen.queryByRole('button', { name: 'Play' }), kind).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Flip a Quark/ }), kind).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'OK' }), kind).not.toBeInTheDocument();
    }
  );

  it.each(kinds)('%s mounts Results from the held result and OK acknowledges', async (kind) => {
    const ui = uiFor(kind);
    const binding = bindingFor(kind);
    const dispatch = vi.fn<GameDispatch>();
    await renderStageShell(
      <MinigameStageShell
        ui={ui}
        container={containerFor(kind, dispatch)}
        pendingResult={heldWon(binding)}
        lastAssist={null}
        renderChrome={renderChrome}
      />
    );
    const results = await screen.findByTestId('minigame-results');
    expect(results, kind).toHaveTextContent('You won');
    expect(document.querySelector('[data-chrome="full"]'), kind).not.toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(dispatch, kind).toHaveBeenCalledWith({ type: 'MINIGAME_ACKNOWLEDGE_RESULT' });
  });
});
