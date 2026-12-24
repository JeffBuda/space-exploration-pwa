import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { checkFreighterScript } from '@/lib/pybotFreighterCheck';
import { locatedTestBot } from '@/test/hackBotFixtures';
import { HackedBotsPanel } from './HackedBotsPanel';

const BOT = locatedTestBot();

function renderPanel() {
  const handlers = {
    onArmScript: vi.fn(),
    onCopyToNote: vi.fn(),
    onSetSettlement: vi.fn(),
    onPause: vi.fn(),
    onResume: vi.fn(),
  };
  render(
    <HackedBotsPanel
      bots={[BOT]}
      placeLabel={(id) => id}
      checkScript={checkFreighterScript}
      {...handlers}
    />
  );
  return handlers;
}

describe('HackedBotsPanel', () => {
  it('opens the editor and returns to the list on close', async () => {
    renderPanel();
    await userEvent.click(screen.getByRole('button', { name: 'Open Editor' }));
    expect(screen.getByTestId('hack-bot-editor')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('list', { name: 'Hacked Bots' })).toBeInTheDocument();
  });

  it('forwards Arm / Commit from the editor with the bot id', async () => {
    const { onArmScript } = renderPanel();
    await userEvent.click(screen.getByRole('button', { name: 'Open Editor' }));
    await userEvent.click(screen.getByRole('button', { name: 'Arm / Commit' }));
    expect(onArmScript).toHaveBeenCalledWith('bot-1', BOT.armedScriptSource, false);
  });

  it('copies the armed source of a bot from the list', async () => {
    const { onCopyToNote } = renderPanel();
    await userEvent.click(screen.getByRole('button', { name: 'Copy Source to Note' }));
    expect(onCopyToNote).toHaveBeenCalledWith('bot-1', BOT.armedScriptSource);
  });

  it('forwards settlement, pause and resume from the list', async () => {
    const { onSetSettlement, onPause } = renderPanel();
    await userEvent.click(screen.getByRole('radio', { name: 'My account' }));
    await userEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(onSetSettlement).toHaveBeenCalledWith('bot-1', 'player');
    expect(onPause).toHaveBeenCalledWith('bot-1');
  });
});
