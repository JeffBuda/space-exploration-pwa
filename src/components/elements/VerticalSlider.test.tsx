import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { stubPointerEvents } from '@/test/mapDom';
import { VerticalSlider } from './VerticalSlider';

const TRACK = { top: 100, height: 228 };
/** Half the thumb: the pointer rests this far inside each end of the track. */
const INSET = 14;

function renderSlider(overrides: Partial<Parameters<typeof VerticalSlider>[0]> = {}) {
  const onChange = vi.fn();
  render(
    <VerticalSlider
      label="Volume"
      value={50}
      min={0}
      max={100}
      step={5}
      valueText="50%"
      onChange={onChange}
      {...overrides}
    />
  );
  const slider = screen.getByRole('slider', { name: 'Volume' });
  slider.getBoundingClientRect = () => ({
    ...TRACK,
    bottom: 0,
    left: 0,
    right: 44,
    width: 44,
    x: 0,
    y: TRACK.top,
    toJSON: () => ({}),
  });
  return { slider, onChange };
}

beforeEach(() => stubPointerEvents());

describe('VerticalSlider', () => {
  it('is an upright slider that reads its range and value aloud', () => {
    const { slider } = renderSlider();
    expect(slider).toHaveAttribute('aria-orientation', 'vertical');
    expect(slider).toHaveAttribute('aria-valuemin', '0');
    expect(slider).toHaveAttribute('aria-valuemax', '100');
    expect(slider).toHaveAttribute('aria-valuenow', '50');
    expect(slider).toHaveAttribute('aria-valuetext', '50%');
    expect(slider).toHaveTextContent('50%');
    expect(slider).toHaveAttribute('tabindex', '0');
  });

  it('keeps the value it shows inside the range', () => {
    const { slider } = renderSlider({ value: 400 });
    expect(slider).toHaveAttribute('aria-valuenow', '100');
  });

  it('puts the thumb at the top for the maximum and at the bottom for the minimum', () => {
    const { slider } = renderSlider({ value: 100 });
    const thumb = slider.querySelector<HTMLElement>('span[style*="top"]');
    expect(thumb?.style.top).toBe('calc(0 * (100% - 28px))');
    render(<VerticalSlider label="Low" value={0} min={0} max={100} step={5} onChange={vi.fn()} />);
    const low = screen
      .getByRole('slider', { name: 'Low' })
      .querySelector<HTMLElement>('span[style*="top"]');
    expect(low?.style.top).toBe('calc(1 * (100% - 28px))');
  });

  it('moves with the arrow, page and end keys and swallows them', () => {
    const { slider, onChange } = renderSlider();
    const press = (key: string) => fireEvent.keyDown(slider, { key });
    press('ArrowUp');
    expect(onChange).toHaveBeenLastCalledWith(55);
    press('ArrowDown');
    expect(onChange).toHaveBeenLastCalledWith(45);
    press('PageUp');
    expect(onChange).toHaveBeenLastCalledWith(100);
    press('Home');
    expect(onChange).toHaveBeenLastCalledWith(0);
    press('End');
    expect(onChange).toHaveBeenLastCalledWith(100);
    expect(fireEvent.keyDown(slider, { key: 'ArrowUp' })).toBe(false);
  });

  it('leaves other keys alone and says nothing when a key would not change the value', () => {
    const { slider, onChange } = renderSlider({ value: 100 });
    expect(fireEvent.keyDown(slider, { key: 'Tab' })).toBe(true);
    fireEvent.keyDown(slider, { key: 'ArrowUp' });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('jumps under the finger on a press and follows a drag, continuously', () => {
    const { slider, onChange } = renderSlider();
    fireEvent.pointerDown(slider, { pointerId: 1, clientY: TRACK.top + INSET });
    expect(onChange).toHaveBeenLastCalledWith(100);
    const quarter = TRACK.top + INSET + (TRACK.height - 2 * INSET) * 0.75;
    fireEvent.pointerMove(slider, { pointerId: 1, clientY: quarter });
    expect(onChange).toHaveBeenLastCalledWith(expect.closeTo(25, 6));
    fireEvent.pointerMove(slider, { pointerId: 1, clientY: TRACK.top + TRACK.height - INSET });
    expect(onChange).toHaveBeenLastCalledWith(0);
  });

  it('stops following once the finger lifts or the touch is cancelled', () => {
    const { slider, onChange } = renderSlider();
    fireEvent.pointerDown(slider, { pointerId: 1, clientY: TRACK.top + INSET });
    fireEvent.pointerUp(slider, { pointerId: 1 });
    onChange.mockClear();
    fireEvent.pointerMove(slider, { pointerId: 1, clientY: TRACK.top + 100 });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.pointerDown(slider, { pointerId: 2, clientY: TRACK.top + INSET });
    fireEvent.pointerCancel(slider, { pointerId: 2 });
    onChange.mockClear();
    fireEvent.pointerMove(slider, { pointerId: 2, clientY: TRACK.top + 100 });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('ignores a hover that never pressed', () => {
    const { slider, onChange } = renderSlider();
    fireEvent.pointerMove(slider, { pointerId: 1, clientY: TRACK.top + 100 });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('does nothing while disabled, and leaves the tab order', () => {
    const { slider, onChange } = renderSlider({ disabled: true });
    expect(slider).toHaveAttribute('aria-disabled', 'true');
    expect(slider).toHaveAttribute('tabindex', '-1');
    fireEvent.pointerDown(slider, { pointerId: 1, clientY: TRACK.top + INSET });
    fireEvent.keyDown(slider, { key: 'ArrowUp' });
    expect(onChange).not.toHaveBeenCalled();
  });
});
