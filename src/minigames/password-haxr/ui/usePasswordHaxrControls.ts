import { useCallback, useEffect } from 'react';
import { PASSWORD_HAXR } from '../constants';

export interface HaxrControls {
  /** Tries a letter (its index, 0 for A) in the active slot. */
  readonly onGuess: (letter: number) => void;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
}

/** The letter a key press means, or null when it is not a plain A to Z press aimed at the game. */
export function letterForKeyEvent(event: KeyboardEvent): number | null {
  if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return null;
  if (isTypingTarget(event.target)) return null;
  const letter = PASSWORD_HAXR.ALPHABET.indexOf(event.key.toUpperCase());
  return event.key.length === 1 && letter >= 0 ? letter : null;
}

/** Keyboard and keypad guesses, each logged once through `input` for the next step. */
export function usePasswordHaxrControls(
  input: (raw: readonly number[]) => void,
  enabled: boolean
): HaxrControls {
  const onGuess = useCallback(
    (letter: number) => {
      input([letter]);
    },
    [input]
  );
  useEffect(() => {
    if (!enabled) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      const letter = letterForKeyEvent(event);
      if (letter === null) return;
      event.preventDefault();
      onGuess(letter);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [enabled, onGuess]);
  return { onGuess };
}
