import { createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { LocatedHackBot } from '@/engine/hackBot.types';
import { HACK_BOT_PRESETS } from '@/lib/hackBotPresets';
import { checkFreighterScript } from '@/lib/pybotFreighterCheck';
import { locatedTestBot } from '@/test/hackBotFixtures';
import { HackBotEditorScreen } from './HackBotEditorScreen';
import { expectNoNpcWord } from '@/test/noNpcCopy';

const BOT = locatedTestBot();

/** CodeMirror needs a real layout engine; the screen's logic is tested through a textarea that honours the same handle. */
vi.mock('@/components/layout/drawer/PyBotCodeEditor', () => ({
  default: (props: {
    initialSource: string;
    ariaLabel: string;
    onChange: (next: string) => void;
    onHandle?: (handle: { insertAtCaret: (text: string) => void } | null) => void;
  }) =>
    createElement('textarea', {
      'aria-label': props.ariaLabel,
      'data-testid': 'pybot-source-editor',
      defaultValue: props.initialSource,
      onChange: (event: { target: { value: string } }) => {
        props.onChange(event.target.value);
      },
      ref: (el: HTMLTextAreaElement | null) => {
        if (!el) return undefined;
        el.setSelectionRange(el.value.length, el.value.length);
        props.onHandle?.({
          insertAtCaret: (text) => {
            el.setRangeText(text, el.selectionEnd, el.selectionEnd, 'end');
            props.onChange(el.value);
          },
        });
        return () => props.onHandle?.(null);
      },
    }),
}));

/** Renders the editor and waits for the lazy code editor to replace the plain fallback. */
async function renderEditor(bot: LocatedHackBot = BOT) {
  const handlers = { onArmScript: vi.fn(), onCopySourceToNote: vi.fn(), onClose: vi.fn() };
  render(<HackBotEditorScreen bot={bot} checkScript={checkFreighterScript} {...handlers} />);
  await screen.findByTestId('pybot-source-editor');
  return handlers;
}

function script(): HTMLTextAreaElement {
  const el = screen.getByRole('textbox', { name: 'Bot script' });
  if (!(el instanceof HTMLTextAreaElement)) throw new Error('expected the bot script textarea');
  return el;
}

describe('HackBotEditorScreen', () => {
  it('starts the buffer on the bot’s armed script', async () => {
    await renderEditor();
    expect(script().value).toBe(BOT.armedScriptSource);
  });

  it('arms a valid script with isRestoredDefault false', async () => {
    const { onArmScript } = await renderEditor();
    await userEvent.click(screen.getByRole('button', { name: 'Arm / Commit' }));
    expect(onArmScript).toHaveBeenCalledWith('bot-1', BOT.armedScriptSource, false);
  });

  it('blocks Arm / Commit for an invalid script and shows the reason inline', async () => {
    const { onArmScript } = await renderEditor();
    await userEvent.clear(script());
    await userEvent.click(screen.getByRole('button', { name: 'Arm / Commit' }));

    expect(onArmScript).not.toHaveBeenCalled();
    expect(screen.getByText('The script is empty.')).toBeInTheDocument();
  });

  it('blocks a script the real Check refuses and says which line to fix', async () => {
    const { onArmScript } = await renderEditor();
    fireEvent.change(script(), { target: { value: 'def main():\n    return (1 +\n' } });
    fireEvent.click(screen.getByRole('button', { name: 'Arm / Commit' }));

    expect(onArmScript).not.toHaveBeenCalled();
    expect(screen.getByText(/^Line \d+: /)).toBeInTheDocument();
  });

  it('Restore Default fills only the buffer and does not arm', async () => {
    const { onArmScript } = await renderEditor();
    await userEvent.clear(script());
    await userEvent.type(script(), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Restore Default Script' }));

    expect(script().value).toBe(BOT.defaultScriptSource);
    expect(onArmScript).not.toHaveBeenCalled();
  });

  it('arms with isRestoredDefault true after a restore, until the text is edited', async () => {
    const { onArmScript } = await renderEditor();
    await userEvent.click(screen.getByRole('button', { name: 'Restore Default Script' }));
    await userEvent.click(screen.getByRole('button', { name: 'Arm / Commit' }));
    expect(onArmScript).toHaveBeenLastCalledWith('bot-1', BOT.defaultScriptSource, true);

    await userEvent.type(script(), '\n# note');
    await userEvent.click(screen.getByRole('button', { name: 'Arm / Commit' }));
    expect(onArmScript).toHaveBeenLastCalledWith('bot-1', script().value, false);
  });

  it('Copy Source to Note passes the live unsaved buffer', async () => {
    const { onCopySourceToNote } = await renderEditor();
    await userEvent.type(script(), '\n# unsaved');
    await userEvent.click(screen.getByRole('button', { name: 'Copy Source to Note' }));
    expect(onCopySourceToNote).toHaveBeenCalledWith('bot-1', `${BOT.armedScriptSource}\n# unsaved`);
  });

  it('calls onClose from Close', async () => {
    const { onClose } = await renderEditor();
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders no NPC wording in visible text', async () => {
    await renderEditor();
    expectNoNpcWord(document.body.textContent);
  });
});

describe('HackBotEditorScreen guide and snippets', () => {
  const PRESET = HACK_BOT_PRESETS[0];

  it('keeps the guide closed until it is opened', async () => {
    await renderEditor();
    expect(
      screen.queryByRole('button', { name: `Inject ${PRESET.label}` })
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Show Hack Guide' }));
    expect(screen.getByRole('button', { name: `Inject ${PRESET.label}` })).toBeInTheDocument();
  });

  it('injects a snippet at the caret and keeps the surrounding code', async () => {
    const { onArmScript } = await renderEditor();
    await userEvent.click(screen.getByRole('button', { name: 'Show Hack Guide' }));
    const before = script().value;
    script().setSelectionRange(5, 5);
    fireEvent.select(script());
    await userEvent.click(screen.getByRole('button', { name: `Inject ${PRESET.label}` }));

    expect(script().value).toBe(`${before.slice(0, 5)}${PRESET.code}${before.slice(5)}`);
    expect(onArmScript).not.toHaveBeenCalled();
  });

  it('appends a snippet when the caret was never placed', async () => {
    await renderEditor();
    await userEvent.click(screen.getByRole('button', { name: 'Show Hack Guide' }));
    const before = script().value;
    await userEvent.click(screen.getByRole('button', { name: `Inject ${PRESET.label}` }));
    expect(script().value).toBe(`${before}${PRESET.code}`);
  });

  it('renders no NPC wording in the guide either', async () => {
    await renderEditor();
    await userEvent.click(screen.getByRole('button', { name: 'Show Hack Guide' }));
    expectNoNpcWord(document.body.textContent);
  });
});
