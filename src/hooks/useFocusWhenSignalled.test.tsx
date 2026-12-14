import { renderHook } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { useFocusWhenSignalled } from './useFocusWhenSignalled';

let container: HTMLDivElement | null = null;

afterEach(() => {
  container?.remove();
  container = null;
});

function setupContainer(): HTMLInputElement {
  container = document.createElement('div');
  const input = document.createElement('input');
  container.append(input);
  document.body.append(container);
  return input;
}

describe('useFocusWhenSignalled', () => {
  it('does not focus at signal 0, focuses when the signal becomes positive', () => {
    const input = setupContainer();
    const { rerender } = renderHook(
      ({ signal }: { signal: number }) => {
        const ref = useRef<HTMLDivElement>(container);
        useFocusWhenSignalled(ref, signal);
      },
      { initialProps: { signal: 0 } }
    );
    expect(input).not.toHaveFocus();
    rerender({ signal: 1 });
    expect(input).toHaveFocus();
  });

  it('is a no-op without a container', () => {
    const { rerender } = renderHook(
      ({ signal }: { signal: number }) => {
        const ref = useRef<HTMLDivElement>(null);
        useFocusWhenSignalled(ref, signal);
      },
      { initialProps: { signal: 0 } }
    );
    expect(() => rerender({ signal: 1 })).not.toThrow();
  });
});
