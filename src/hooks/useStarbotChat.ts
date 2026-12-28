import type { GameDispatch, GameState } from '@/engine/gameStateMachine.types';
import type { VoiceOutputControl } from '@/lib/voiceOutputControl';
import {
  useCopilotSession,
  type CopilotChatView,
  type CopilotSessionOptions,
} from './useCopilotSession';
import { useVoiceOutput } from './useVoiceOutput';

/** What the StarBot chat tab renders: the conversation, and the controls for spoken replies. */
export interface StarbotChatView extends CopilotChatView {
  readonly voiceOutput: VoiceOutputControl;
}

/**
 * The StarBot chat the shell hands to its screens: the Co-Pilot session, with every reply a
 * command produces also read aloud when the player has voice replies on.
 */
export function useStarbotChat(
  state: GameState,
  dispatch: GameDispatch,
  options: Omit<CopilotSessionOptions, 'onReplies'> = {}
): StarbotChatView {
  const voiceOutput = useVoiceOutput();
  const chat = useCopilotSession(state, dispatch, {
    ...options,
    onReplies: voiceOutput.speakReplies,
  });
  return { ...chat, voiceOutput: voiceOutput.control };
}
