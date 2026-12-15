export const KEYBOARD_GAP_PX = 120;

/**
 * The tallest height seen while no field is focused. A focused field means a shrunk viewport
 * may be the soft keyboard, so it never teaches the baseline — except the first measurement,
 * because detection cannot switch on without any baseline at all.
 */
export function nextBaselineHeight({
  innerHeight,
  visualHeight,
  currentBaselineHeight = 0,
  editableFocused = false,
}: {
  innerHeight: number;
  visualHeight: number | null;
  currentBaselineHeight?: number;
  editableFocused?: boolean;
}): number {
  if (editableFocused && currentBaselineHeight > 0) return currentBaselineHeight;
  return Math.max(currentBaselineHeight, innerHeight, visualHeight ?? 0);
}

const EDITABLE_INPUT_TYPES = new Set(['', 'text', 'search', 'url', 'tel', 'email', 'password']);

/** Whether the focused element is a text field the soft keyboard belongs to. */
export function isEditableFocused(element: Element | null): boolean {
  if (!element) return false;
  if (element.tagName === 'TEXTAREA') return true;
  if (element.tagName === 'INPUT') {
    return EDITABLE_INPUT_TYPES.has((element as HTMLInputElement).type.toLowerCase());
  }
  return (element as HTMLElement).isContentEditable;
}

const NON_ENTRY_INPUT_TYPES = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'hidden',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
]);

/**
 * Whether the focused element raises an on-screen input view: the keyboard for a text field, or
 * the native wheel/date picker for a `select` or date/number input. Both shrink the visual
 * viewport on iOS, so a short viewport next to one is not a stuck viewport.
 */
export function isInputViewFocused(element: Element | null): boolean {
  if (!element) return false;
  if (element.tagName === 'TEXTAREA' || element.tagName === 'SELECT') return true;
  if (element.tagName === 'INPUT') {
    return !NON_ENTRY_INPUT_TYPES.has((element.getAttribute('type') ?? 'text').toLowerCase());
  }
  return 'isContentEditable' in element && element.isContentEditable === true;
}

/** The soft keyboard is up: a text field is focused and the visual viewport lost > the gap. */
export function resolveKeyboardOpen({
  visualHeight,
  baselineHeight = 0,
  editableFocused = false,
}: {
  visualHeight: number | null;
  baselineHeight?: number;
  editableFocused?: boolean;
}): boolean {
  if (!editableFocused || visualHeight === null || visualHeight <= 0) return false;
  return baselineHeight - visualHeight > KEYBOARD_GAP_PX;
}
