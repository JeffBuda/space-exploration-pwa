import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createSeededHackBot } from '@/engine/hackBotTemplates';
import type { HackBotRecord } from '@/engine/hackBotTypes';
import { HackBotEditorScreen } from './HackBotEditorScreen';

const BOT: HackBotRecord = {
  ...createSeededHackBot({
    id: 'bot-1',
    name: 'Freighter Bot',
    archetype: 'arbitrage',
    currentNodeId: 'sol-earth-port',
    homePortId: 'sol-earth-port',
    awayPortId: 'alpha-ring-port',
    symbol: 'ORE',
    dummyAccountLabel: 'ACCT-ABC-904',
    batchQty: 5,
  }),
  hijacked: true,
};

function renderEditor(bot: HackBotRecord = BOT) {
  const handlers = { onArmScript: vi.fn(), onCopySourceToNote: vi.fn(), onClose: vi.fn() };
  render(<HackBotEditorScreen bot={bot} {...handlers} />);
  return handlers;
}

function script(): HTMLTextAreaElement {
  const el = screen.getByRole('textbox', { name: 'Bot script' });
  if (!(el instanceof HTMLTextAreaElement)) throw new Error('expected the bot script textarea');
  return el;
}

describe('HackBotEditorScreen', () => {
  it('starts the buffer on the bot’s armed script', () => {
    renderEditor();
    expect(script().value).toBe(BOT.armedScriptSource);
  });

  it('arms a valid script with isRestoredDefault false', async () => {
    const { onArmScript } = renderEditor();
    await userEvent.click(screen.getByRole('button', { name: 'Arm / Commit' }));
    expect(onArmScript).toHaveBeenCalledWith('bot-1', BOT.armedScriptSource, false);
  });

  it('blocks Arm / Commit for an invalid script and shows the reason inline', async () => {
    const { onArmScript } = renderEditor();
    await userEvent.clear(script());
    await userEvent.click(screen.getByRole('button', { name: 'Arm / Commit' }));

    expect(onArmScript).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('empty');
  });

  it('Restore Default fills only the buffer and does not arm', async () => {
    const { onArmScript } = renderEditor();
    await userEvent.clear(script());
    await userEvent.type(script(), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Restore Default Script' }));

    expect(script().value).toBe(BOT.defaultScriptSource);
    expect(onArmScript).not.toHaveBeenCalled();
  });

  it('arms with isRestoredDefault true after a restore, until the text is edited', async () => {
    const { onArmScript } = renderEditor();
    await userEvent.click(screen.getByRole('button', { name: 'Restore Default Script' }));
    await userEvent.click(screen.getByRole('button', { name: 'Arm / Commit' }));
    expect(onArmScript).toHaveBeenLastCalledWith('bot-1', BOT.defaultScriptSource, true);

    await userEvent.type(script(), '\n# note');
    await userEvent.click(screen.getByRole('button', { name: 'Arm / Commit' }));
    expect(onArmScript).toHaveBeenLastCalledWith('bot-1', script().value, false);
  });

  it('Copy Source to Note passes the live unsaved buffer', async () => {
    const { onCopySourceToNote } = renderEditor();
    await userEvent.type(script(), '\n# unsaved');
    await userEvent.click(screen.getByRole('button', { name: 'Copy Source to Note' }));
    expect(onCopySourceToNote).toHaveBeenCalledWith('bot-1', `${BOT.armedScriptSource}\n# unsaved`);
  });

  it('calls onClose from Close', async () => {
    const { onClose } = renderEditor();
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders no NPC wording in visible text', () => {
    renderEditor();
    expect(document.body.textContent).not.toMatch(/\bnpc\b/i);
  });
});
