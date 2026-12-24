import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { checkHackBotScript } from '@/lib/hackBotScriptCheck';
import { locatedTestBot } from '@/test/hackBotFixtures';
import { HackedBotsPanel } from './HackedBotsPanel';

const BOT = locatedTestBot();

function renderPanel() {
  const handlers = { onArmScript: vi.fn(), onCopyToNote: vi.fn() };
  render(
    <HackedBotsPanel
      bots={[BOT]}
      playerNodeId="sol-earth-port"
      checkScript={checkHackBotScript}
      {...handlers}
    />
  );
  return handlers;
}

describe('HackedBotsPanel', () => {
  it('opens the editor for a co-located bot and returns to the list on close', async () => {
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
});
