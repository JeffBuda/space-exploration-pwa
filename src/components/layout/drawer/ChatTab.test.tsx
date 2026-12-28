/**
 * ChatTab (StarBot drawer tab): scroll-isolated feed, alternating bubbles, inline
 * Confirm / Cancel on the pending proposal, quick-prompt chips, and the bottom input bar.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { CopilotMessage } from '@/lib/copilotSession';
import {
  latestMockSpeechRecognition,
  resetMockSpeechRecognition,
  MockSpeechRecognition,
} from '@/test/mockSpeechRecognition';
import { buildCopilotState } from '@/test/copilotFixture';
import type { VoiceOutputControl } from '@/lib/voiceOutputControl';
import { ChatTab, type ChatTabProps } from './ChatTab';

/** A market state where both `select <system>` and `sell 3 <element>` really plan. */
const MARKET_STATE = buildCopilotState({ gamePhase: 'SPACEPORT_MARKET', cargo: { Fe: 5 } });

function msg(id: number, role: CopilotMessage['role'], text: string, extra = {}): CopilotMessage {
  return {
    id,
    role,
    text,
    timestampMs: 0,
    gamePhase: 'STAR_SYSTEM_HUB',
    locationId: 'sol',
    confirmation: 'none',
    ...extra,
  };
}

function setup(props: Partial<ChatTabProps> = {}) {
  const handlers = {
    onSend: vi.fn(),
    onConfirm: vi.fn(),
    onCancel: vi.fn(),
    onCopyChatLog: vi.fn(),
    onDismissCopyFallback: vi.fn(),
  };
  render(<ChatTab {...handlers} {...props} />);
  return handlers;
}

const PENDING = [
  msg(0, 'user', 'select kepler'),
  msg(1, 'copilot', 'I understood: **Plot route to Kepler-186 — 1 hop, 3 EN**. Proceed?', {
    confirmation: 'pending',
  }),
];

describe('ChatTab layout', () => {
  it('shows a hint when the session is empty', () => {
    setup();
    expect(screen.getByText(/StarBot online/)).toBeInTheDocument();
  });

  it('keeps the history in a scroll-isolated live log', () => {
    setup({ messages: PENDING });
    const feed = screen.getByRole('log', { name: 'StarBot conversation' });
    expect(feed).toHaveClass('overflow-y-auto', 'overscroll-contain');
    expect(feed).toHaveAttribute('data-testid', 'chat-feed');
  });

  it('renders alternating user and StarBot bubbles with bold interpretations', () => {
    setup({ messages: PENDING });
    expect(screen.getAllByTestId('chat-bubble-user')).toHaveLength(1);
    const copilot = screen.getByTestId('chat-bubble-copilot');
    expect(within(copilot).getByText('Plot route to Kepler-186 — 1 hop, 3 EN').tagName).toBe(
      'STRONG'
    );
  });

  it('opens with no ChatTab props at all (empty drawer panel)', () => {
    render(<ChatTab />);
    expect(screen.getByRole('textbox', { name: 'Message to StarBot' })).toBeInTheDocument();
  });

  it('renders tappable quick-prompt chips under a help reply and sends on tap', async () => {
    const { onSend } = setup({
      messages: [
        msg(0, 'copilot', 'Help text', {
          quickPrompts: ['scan', 'help navigation'],
        }),
      ],
    });
    const chip = screen.getByRole('button', { name: 'help navigation' });
    expect(chip).toHaveClass('min-h-[44px]');
    await userEvent.click(chip);
    expect(onSend).toHaveBeenCalledWith('help navigation');
  });

  it('offers quick prompts only on the newest message, since older ones describe a past state', () => {
    setup({
      messages: [
        msg(0, 'copilot', 'Next from Sol', { quickPrompts: ['add Tesla'] }),
        msg(1, 'user', 'add Tesla'),
        msg(2, 'copilot', 'Next from Tesla', { quickPrompts: ['add Ghost'] }),
      ],
    });
    expect(screen.queryByRole('button', { name: 'add Tesla' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'add Ghost' })).toBeInTheDocument();
  });

  it('hides quick prompts while a proposal waits for Confirm or Cancel', () => {
    setup({
      messages: [msg(0, 'copilot', 'Next from Sol', { quickPrompts: ['add Tesla'] })],
      pendingMessageId: 0,
    });
    expect(screen.queryByRole('button', { name: 'add Tesla' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeInTheDocument();
  });
});

describe('iOS keyboard handling', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('uses 16px text (no iOS focus auto-zoom) and a 44px-tall input', () => {
    setup();
    const input = screen.getByRole('textbox', { name: 'Message to StarBot' });
    expect(input).toHaveClass('text-base', 'min-h-[44px]');
    expect(input).not.toHaveClass('text-sm');
  });

  it('keeps the tab shell non-scrolling with scrolling isolated in the feed', () => {
    setup();
    expect(screen.getByTestId('chat-tab')).toHaveClass('overflow-hidden');
    expect(screen.getByTestId('chat-feed')).toHaveClass('overflow-y-auto', 'overscroll-contain');
  });

  it('leaves the page scroll alone when the input blurs, keeping the draft', async () => {
    const scrollTo = vi.fn();
    window.scrollTo = scrollTo;
    setup();
    const input = screen.getByRole('textbox', { name: 'Message to StarBot' });
    await userEvent.type(input, 'status');
    await userEvent.tab();
    expect(input).not.toHaveFocus();
    expect(scrollTo).not.toHaveBeenCalled();
    expect(input).toHaveValue('status');
  });
});

describe('pending proposal', () => {
  it('shows Confirm and Cancel only on the pending bubble, with 44px targets', async () => {
    const { onConfirm, onCancel } = setup({ messages: PENDING, pendingMessageId: 1 });
    const confirm = screen.getByRole('button', { name: 'Confirm' });
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    for (const button of [confirm, cancel]) {
      expect(button).toHaveClass('min-h-[44px]', 'min-w-[88px]');
    }
    await userEvent.click(confirm);
    await userEvent.click(cancel);
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('hides the buttons and shows the outcome once the proposal is resolved', () => {
    setup({
      messages: [
        msg(0, 'copilot', 'one', { confirmation: 'confirmed' }),
        msg(1, 'copilot', 'two', { confirmation: 'cancelled' }),
        msg(2, 'copilot', 'three', { confirmation: 'replaced' }),
        msg(3, 'copilot', 'four', { confirmation: 'blocked' }),
      ],
      pendingMessageId: null,
    });
    expect(screen.queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument();
    for (const label of ['Confirmed', 'Cancelled', 'Replaced', 'Blocked']) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });
});

describe('replies', () => {
  it('has no map button on a route reply: the chat is the interface', () => {
    setup({ messages: [msg(0, 'copilot', 'Route plotted.')] });
    expect(screen.queryByRole('button', { name: /map/i })).not.toBeInTheDocument();
  });

  it('renders a telemetry card', () => {
    setup({
      messages: [
        msg(0, 'copilot', 'Telemetry for Tesla:', {
          card: { title: 'Tesla', rows: [{ label: 'Safety', value: 'Unsafe' }] },
        }),
      ],
    });
    const card = screen.getByRole('region', { name: 'Tesla telemetry' });
    expect(within(card).getByText('Safety')).toBeInTheDocument();
    expect(within(card).getByText('Unsafe')).toBeInTheDocument();
  });
});

describe('input bar', () => {
  it('sends on Enter, then clears the field', async () => {
    const { onSend } = setup();
    const input = screen.getByRole('textbox', { name: 'Message to StarBot' });
    expect(input).toHaveClass('min-h-[44px]');
    await userEvent.type(input, 'select kepler{Enter}');
    expect(onSend).toHaveBeenCalledWith('select kepler');
    expect(input).toHaveValue('');
  });

  it('sends with the Send button, clears the field, and never sends a blank line', async () => {
    const { onSend } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(onSend).not.toHaveBeenCalled();
    const input = screen.getByRole('textbox');
    await userEvent.type(input, 'status');
    await userEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(onSend).toHaveBeenCalledWith('status');
    expect(input).toHaveValue('');
  });

  it('hides Send, Copy and the suggestion strip while the iOS keyboard is up; its Send key sends once and clears', async () => {
    document.documentElement.setAttribute('data-keyboard-open', 'true');
    try {
      const { onSend } = setup({ messages: PENDING });
      // iOS spends the first tap while its keyboard is up without delivering a
      // click, so the buttons are not offered at all in that state.
      expect(screen.queryByRole('button', { name: 'Send message' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Copy chat log' })).not.toBeInTheDocument();
      // Typing on the keyboard replaces one-tap hints: a pending yes/no stays unoffered too.
      expect(screen.queryByLabelText('Suggested commands')).not.toBeInTheDocument();
      const input = screen.getByRole('textbox', { name: 'Message to StarBot' });
      await userEvent.type(input, 'status{Enter}');
      expect(onSend).toHaveBeenCalledTimes(1);
      expect(onSend).toHaveBeenCalledWith('status');
      expect(input).toHaveValue('');
    } finally {
      document.documentElement.removeAttribute('data-keyboard-open');
    }
  });

  it('offers one-tap starters in a single scrollable row while the draft is empty', async () => {
    const { onSend } = setup();
    const strip = screen.getByLabelText('Suggested commands');
    expect(strip).toHaveClass('overflow-x-auto', 'flex');
    expect(screen.queryByLabelText('Quick commands')).not.toBeInTheDocument();
    for (const starter of ['status', 'where', 'cargo', 'what should I do next', 'help']) {
      expect(screen.getByRole('button', { name: starter })).toHaveClass('min-h-[44px]');
    }
    await userEvent.click(screen.getByRole('button', { name: 'status' }));
    expect(onSend).toHaveBeenCalledWith('status');
    expect(screen.getByRole('textbox', { name: 'Message to StarBot' })).toHaveValue('');
  });

  it('offers completions as the draft grows, and hides the strip for free text', async () => {
    setup({ state: MARKET_STATE });
    const input = screen.getByRole('textbox', { name: 'Message to StarBot' });
    await userEvent.type(input, 'sel');
    expect(screen.getByRole('button', { name: 'select <system>' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'sell 3 <element>' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'status' })).not.toBeInTheDocument();
    await userEvent.type(input, 'ect kepler');
    expect(screen.queryByLabelText('Suggested commands')).not.toBeInTheDocument();
  });

  it('inserts a completion and pre-selects its placeholder instead of sending', async () => {
    setup({ state: MARKET_STATE });
    const input = screen.getByRole('textbox', { name: 'Message to StarBot' });
    await userEvent.type(input, 'sel');
    await userEvent.click(screen.getByRole('button', { name: 'select <system>' }));
    expect(input).toHaveValue('select <system>');
    expect(input).toHaveFocus();
    if (!(input instanceof HTMLInputElement)) throw new Error('expected a text input');
    expect(input.selectionStart).toBe('select '.length);
    expect(input.selectionEnd).toBe('select <system>'.length);
  });

  it('uses the (self-erasing) placeholder as the zero-height hint when the draft is empty', async () => {
    setup();
    const input = screen.getByRole('textbox', { name: 'Message to StarBot' });
    expect(input).toHaveAttribute('placeholder', 'Type a command… try "help"');
    await userEvent.type(input, 's');
    // Once typing starts the placeholder is gone — the strip takes over from here.
    expect(screen.getByRole('button', { name: 'status' })).toBeInTheDocument();
  });

  it('switches the placeholder to the pending confirmation while a proposal awaits', () => {
    // No Web Speech stub here: the typed hint is the graceful-degradation wording.
    setup({ messages: PENDING, pendingMessageId: 1 });
    expect(screen.getByRole('textbox', { name: 'Message to StarBot' })).toHaveAttribute(
      'placeholder',
      'Type "yes" to confirm…'
    );
  });

  it('offers only yes/no while a proposal is pending, and sends them on tap', async () => {
    const { onSend } = setup({ messages: PENDING, pendingMessageId: 1 });
    expect(screen.getByRole('button', { name: 'yes' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'no' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'status' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'yes' }));
    expect(onSend).toHaveBeenCalledWith('yes');
  });

  it('keeps commands lowercase-friendly: no autocapitalize/autocorrect, Send return key', () => {
    setup();
    const input = screen.getByRole('textbox', { name: 'Message to StarBot' });
    expect(input).toHaveAttribute('autocapitalize', 'none');
    expect(input).toHaveAttribute('autocorrect', 'off');
    expect(input).toHaveAttribute('autocomplete', 'off');
    expect(input).toHaveAttribute('enterkeyhint', 'send');
    expect(input).toHaveAttribute('spellcheck', 'false');
  });
});

describe('copy chat log', () => {
  it('disables the Copy chat log button while the conversation is empty', () => {
    setup();
    expect(screen.getByRole('button', { name: 'Copy chat log' })).toBeDisabled();
  });

  it('the Copy chat log button calls back without sending a message', async () => {
    const { onCopyChatLog, onSend } = setup({ messages: PENDING });
    const button = screen.getByRole('button', { name: 'Copy chat log' });
    expect(button).toBeEnabled();
    expect(button).toHaveClass('min-h-[44px]');
    await userEvent.click(button);
    expect(onCopyChatLog).toHaveBeenCalledTimes(1);
    expect(onSend).not.toHaveBeenCalled();
  });

  it('shows the transcript as selectable read-only text when the clipboard failed', async () => {
    const { onDismissCopyFallback } = setup({
      messages: PENDING,
      copyFallbackText: 'USER\n  status',
    });
    const readout = screen.getByRole('textbox', { name: /chat transcript/i });
    expect(readout).toHaveValue('USER\n  status');
    expect(readout).toHaveAttribute('readonly');
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onDismissCopyFallback).toHaveBeenCalledTimes(1);
  });

  it('shows no fallback readout when there is no failed copy', () => {
    setup({ messages: PENDING });
    expect(screen.queryByRole('textbox', { name: /chat transcript/i })).not.toBeInTheDocument();
  });
});

describe('voice-first composer', () => {
  beforeEach(() => {
    resetMockSpeechRecognition();
    vi.stubGlobal('SpeechRecognition', MockSpeechRecognition);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders the primary mic button and keeps the text input collapsed', () => {
    setup();
    const speak = screen.getByRole('button', { name: 'Tap to speak to StarBot' });
    expect(speak).toBeInTheDocument();
    expect(speak).toHaveClass('min-h-[48px]');
    expect(speak).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByRole('textbox', { name: 'Message to StarBot' })).not.toBeInTheDocument();
    const typeInstead = screen.getByRole('button', { name: 'Type instead' });
    expect(typeInstead).toHaveClass('min-h-[44px]');
    expect(screen.queryByText(/Voice isn’t available/)).not.toBeInTheDocument();
  });

  it('starts listening on tap, shows the interim transcript live, and stops on a second tap', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'Tap to speak to StarBot' }));
    const recognition = latestMockSpeechRecognition();
    expect(recognition.started).toBe(true);
    expect(recognition.lang).toBe('en-US');
    expect(recognition.interimResults).toBe(true);
    expect(recognition.continuous).toBe(false);
    const stop = screen.getByRole('button', { name: 'Stop listening' });
    expect(stop).toHaveAttribute('aria-pressed', 'true');
    act(() => recognition.emitInterim('what should I do'));
    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(status).toHaveTextContent('Listening… “what should I do”');
    await userEvent.click(stop);
    expect(recognition.stopped).toBe(true);
    expect(screen.getByRole('button', { name: 'Tap to speak to StarBot' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
  });

  it('submits the final transcript through the same onSend as typed input', async () => {
    const { onSend } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Tap to speak to StarBot' }));
    act(() => latestMockSpeechRecognition().emitFinal('select kepler'));
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(onSend).toHaveBeenCalledWith('select kepler');
    // The text field stays unmounted: voice never pops the soft keyboard.
    expect(screen.queryByRole('textbox', { name: 'Message to StarBot' })).not.toBeInTheDocument();
  });

  it('sends a spoken “yes” through onSend while a proposal is pending, keeping the gate in the session', async () => {
    const { onSend } = setup({ messages: PENDING, pendingMessageId: 1 });
    await userEvent.click(screen.getByRole('button', { name: 'Tap to speak to StarBot' }));
    act(() => latestMockSpeechRecognition().emitFinal('yes'));
    expect(onSend).toHaveBeenCalledWith('yes');
  });

  it('reveals and focuses the text input from “Type instead”, and returns via the Voice toggle', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'Type instead' }));
    const input = screen.getByRole('textbox', { name: 'Message to StarBot' });
    expect(input).toBeInTheDocument();
    expect(input).toHaveFocus();
    expect(
      screen.queryByRole('button', { name: 'Tap to speak to StarBot' })
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Use voice instead' }));
    expect(screen.getByRole('button', { name: 'Tap to speak to StarBot' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Message to StarBot' })).not.toBeInTheDocument();
  });

  it('expands and focuses the text fallback when microphone permission is denied', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'Tap to speak to StarBot' }));
    act(() => latestMockSpeechRecognition().emitError('not-allowed'));
    expect(
      screen.queryByRole('button', { name: 'Tap to speak to StarBot' })
    ).not.toBeInTheDocument();
    const input = screen.getByRole('textbox', { name: 'Message to StarBot' });
    expect(screen.getByRole('status')).toHaveTextContent(/Microphone access was denied/);
    expect(input).toHaveFocus();
  });

  it('keeps voice primary after a no-speech error, showing a retry note', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'Tap to speak to StarBot' }));
    act(() => latestMockSpeechRecognition().emitError('no-speech'));
    expect(screen.getByRole('button', { name: 'Tap to speak to StarBot' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Message to StarBot' })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/didn’t hear anything/);
  });

  it('offers the text input with an explanatory note when the browser has no Web Speech', () => {
    vi.stubGlobal('SpeechRecognition', undefined);
    vi.stubGlobal('webkitSpeechRecognition', undefined);
    setup();
    expect(
      screen.queryByRole('button', { name: 'Tap to speak to StarBot' })
    ).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Message to StarBot' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/Voice isn’t available in this browser/);
    expect(screen.queryByRole('button', { name: 'Use voice instead' })).not.toBeInTheDocument();
  });

  it('hides every voice affordance and copy when the browser has no Web Speech', () => {
    vi.stubGlobal('SpeechRecognition', undefined);
    vi.stubGlobal('webkitSpeechRecognition', undefined);
    setup({ messages: [] });
    // No mic/speak/stop button of any label, and no spoken-command copy anywhere.
    expect(
      screen.queryByRole('button', { name: /speak|voice|listening/i })
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/Tap to Speak|say a command/i)).not.toBeInTheDocument();
    expect(screen.getByText(/StarBot online\. Type a command/)).toBeInTheDocument();
    const input = screen.getByRole('textbox', { name: 'Message to StarBot' });
    expect(input).toBeInTheDocument();
  });

  it('keeps the spoken pending placeholder when voice is supported', async () => {
    setup({ messages: PENDING, pendingMessageId: 1 });
    await userEvent.click(screen.getByRole('button', { name: 'Type instead' }));
    expect(screen.getByRole('textbox', { name: 'Message to StarBot' })).toHaveAttribute(
      'placeholder',
      'Say "yes" to confirm…'
    );
  });
});

function voiceOutputFixture(overrides: Partial<VoiceOutputControl> = {}): VoiceOutputControl {
  return {
    supported: true,
    enabled: false,
    speaking: false,
    prefs: { enabled: false, voiceUri: null, rate: 1, pitch: 1 },
    voices: [],
    automaticVoice: null,
    onEnabledChange: vi.fn(),
    onStop: vi.fn(),
    onListenStart: vi.fn(),
    onVoiceChange: vi.fn(),
    onRateChange: vi.fn(),
    onPitchChange: vi.fn(),
    onTest: vi.fn(),
    ...overrides,
  };
}

describe('spoken replies', () => {
  beforeEach(() => {
    resetMockSpeechRecognition();
    vi.stubGlobal('SpeechRecognition', MockSpeechRecognition);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows no speaker button when the shell offers no spoken replies', () => {
    setup();
    expect(screen.queryByRole('button', { name: 'Speak StarBot replies' })).not.toBeInTheDocument();
  });

  it('hides the speaker button in a browser that cannot speak', () => {
    setup({ voiceOutput: voiceOutputFixture({ supported: false }) });
    expect(screen.queryByRole('button', { name: 'Speak StarBot replies' })).not.toBeInTheDocument();
  });

  it('shows the switch next to the microphone and flips it on a tap', async () => {
    const voiceOutput = voiceOutputFixture();
    setup({ voiceOutput });
    const speaker = screen.getByRole('button', { name: 'Speak StarBot replies' });
    expect(speaker).toHaveAttribute('aria-pressed', 'false');
    expect(speaker).toHaveClass('min-h-[44px]', 'min-w-[44px]');
    await userEvent.click(speaker);
    expect(voiceOutput.onEnabledChange).toHaveBeenCalledWith(true);
  });

  it('shows the switch pressed while replies are spoken, and turns them off on a tap', async () => {
    const voiceOutput = voiceOutputFixture({ enabled: true });
    setup({ voiceOutput });
    const speaker = screen.getByRole('button', { name: 'Speak StarBot replies' });
    expect(speaker).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(speaker);
    expect(voiceOutput.onEnabledChange).toHaveBeenCalledWith(false);
  });

  it('offers Stop only while a reply is being spoken', async () => {
    const quiet = voiceOutputFixture({ enabled: true });
    const { rerender } = render(<ChatTab voiceOutput={quiet} />);
    expect(screen.queryByRole('button', { name: 'Stop speaking' })).not.toBeInTheDocument();
    const talking = voiceOutputFixture({ enabled: true, speaking: true });
    rerender(<ChatTab voiceOutput={talking} />);
    await userEvent.click(screen.getByRole('button', { name: 'Stop speaking' }));
    expect(talking.onStop).toHaveBeenCalledTimes(1);
  });

  it('keeps the switch in the text composer too', async () => {
    const voiceOutput = voiceOutputFixture({ enabled: true });
    setup({ voiceOutput });
    await userEvent.click(screen.getByRole('button', { name: 'Type instead' }));
    await userEvent.click(screen.getByRole('button', { name: 'Speak StarBot replies' }));
    expect(voiceOutput.onEnabledChange).toHaveBeenCalledWith(false);
  });

  it('quiets StarBot before the microphone starts listening, not when it stops', async () => {
    const voiceOutput = voiceOutputFixture({ enabled: true });
    setup({ voiceOutput });
    await userEvent.click(screen.getByRole('button', { name: 'Tap to speak to StarBot' }));
    expect(voiceOutput.onListenStart).toHaveBeenCalledTimes(1);
    expect(latestMockSpeechRecognition().started).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Stop listening' }));
    expect(voiceOutput.onListenStart).toHaveBeenCalledTimes(1);
  });
});
