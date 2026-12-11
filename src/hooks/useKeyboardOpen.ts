import { useEffect, useState } from 'react';
import { KEYBOARD_OPEN_DATA_ATTR } from './useAppViewportHeight';

function readKeyboardOpen(): boolean {
  // Screen also server-renders in tests (node env, no document).
  if (typeof document === 'undefined') return false;
  return document.documentElement.hasAttribute(KEYBOARD_OPEN_DATA_ATTR);
}

/**
 * Whether the soft keyboard is currently up, as tracked by `useAppViewportHeight`
 * (mounted by `App`) from the visual viewport: it shrank well below the full
 * height while a text field is focused. Layouts use this to hide their chrome
 * (HUD, drawer header/tab bar, comms toggle) and give the text output the space.
 *
 * Without the app-level tracker (stories, isolated component tests) the flag is
 * simply absent and this returns `false` — the normal layout.
 */
export function useKeyboardOpen(): boolean {
  const [keyboardOpen, setKeyboardOpen] = useState<boolean>(readKeyboardOpen);

  useEffect(() => {
    const root = document.documentElement;
    const observer = new MutationObserver(() => {
      setKeyboardOpen(readKeyboardOpen());
    });
    observer.observe(root, { attributes: true, attributeFilter: [KEYBOARD_OPEN_DATA_ATTR] });
    return (): void => observer.disconnect();
  }, []);

  return keyboardOpen;
}
