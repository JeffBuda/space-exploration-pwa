// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  KEYBOARD_GAP_PX,
  isEditableFocused,
  isInputViewFocused,
  nextBaselineHeight,
  resolveKeyboardOpen,
} from './keyboardDetection';

describe('resolveKeyboardOpen', () => {
  it('is open only when a focused field loses more than the gap threshold', () => {
    expect(
      resolveKeyboardOpen({ visualHeight: 520, baselineHeight: 844, editableFocused: true })
    ).toBe(true);
    expect(
      resolveKeyboardOpen({
        visualHeight: 844 - KEYBOARD_GAP_PX,
        baselineHeight: 844,
        editableFocused: true,
      })
    ).toBe(false);
  });

  it('is closed with no focused field, however short the viewport reads', () => {
    expect(
      resolveKeyboardOpen({ visualHeight: 520, baselineHeight: 844, editableFocused: false })
    ).toBe(false);
  });

  it('is closed without a visual viewport', () => {
    expect(
      resolveKeyboardOpen({ visualHeight: null, baselineHeight: 844, editableFocused: true })
    ).toBe(false);
  });
});

describe('nextBaselineHeight', () => {
  it('learns the tallest unfocused height and never shrinks on its own', () => {
    expect(nextBaselineHeight({ innerHeight: 844, visualHeight: 844 })).toBe(844);
    expect(
      nextBaselineHeight({
        innerHeight: 520,
        visualHeight: 520,
        currentBaselineHeight: 844,
      })
    ).toBe(844);
  });

  it('does not learn from keyboard-shrunk heights while a field is focused', () => {
    expect(
      nextBaselineHeight({
        innerHeight: 520,
        visualHeight: 520,
        currentBaselineHeight: 844,
        editableFocused: true,
      })
    ).toBe(844);
  });

  it('still learns a first baseline from a focused mount, then freezes it', () => {
    expect(nextBaselineHeight({ innerHeight: 844, visualHeight: 844, editableFocused: true })).toBe(
      844
    );
    expect(
      nextBaselineHeight({
        innerHeight: 520,
        visualHeight: 520,
        currentBaselineHeight: 844,
        editableFocused: true,
      })
    ).toBe(844);
  });

  it('credits the visual height when it exceeds the layout height', () => {
    expect(nextBaselineHeight({ innerHeight: 700, visualHeight: 844 })).toBe(844);
  });
});

describe('isEditableFocused', () => {
  it('is false with no element', () => {
    expect(isEditableFocused(null)).toBe(false);
  });

  it('accepts textareas and text-like inputs, rejects other inputs', () => {
    const textarea = document.createElement('textarea');
    const text = document.createElement('input');
    const plain = document.createElement('input');
    plain.type = 'text';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    const div = document.createElement('div');
    expect(isEditableFocused(textarea)).toBe(true);
    expect(isEditableFocused(text)).toBe(true);
    expect(isEditableFocused(plain)).toBe(true);
    expect(isEditableFocused(checkbox)).toBe(false);
    // jsdom leaves isContentEditable undefined on plain elements; either way it is not editable.
    expect(isEditableFocused(div)).toBeFalsy();
  });
});

describe('isInputViewFocused', () => {
  function input(type: string): HTMLInputElement {
    const element = document.createElement('input');
    element.type = type;
    return element;
  }

  it('is false with no element or a plain element', () => {
    expect(isInputViewFocused(null)).toBe(false);
    expect(isInputViewFocused(document.createElement('div'))).toBe(false);
    expect(isInputViewFocused(document.createElement('button'))).toBe(false);
  });

  it('accepts everything that raises a keyboard or a native picker', () => {
    expect(isInputViewFocused(document.createElement('textarea'))).toBe(true);
    expect(isInputViewFocused(document.createElement('select'))).toBe(true);
    ['text', 'search', 'email', 'number', 'date', 'time', 'password'].forEach((type) => {
      expect(isInputViewFocused(input(type)), type).toBe(true);
    });
  });

  it('rejects inputs that raise nothing', () => {
    ['checkbox', 'radio', 'range', 'button', 'submit', 'color', 'file'].forEach((type) => {
      expect(isInputViewFocused(input(type)), type).toBe(false);
    });
  });

  it('accepts a contenteditable element', () => {
    const editable = document.createElement('div');
    Object.defineProperty(editable, 'isContentEditable', { value: true });
    expect(isInputViewFocused(editable)).toBe(true);
  });
});
