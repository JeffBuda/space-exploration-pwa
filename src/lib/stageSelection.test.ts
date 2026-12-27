import { describe, expect, it, vi } from 'vitest';
import { bodySelection, systemSelection } from './mapSelection';
import type { SelectionSheetView } from './selectionSheetView';
import { stageSelectionViews, type StageSelectionInput } from './stageSelection';

const VIEW = (title: string): SelectionSheetView => ({
  key: title,
  title,
  subtitle: '',
  chips: [],
  details: { kind: 'body', elements: null },
});

function input(over: Partial<StageSelectionInput> = {}) {
  const describe = vi.fn((selection: { systemId: string }) => VIEW(selection.systemId));
  return {
    describe,
    args: {
      describe,
      selection: systemSelection('aaa'),
      hoveredId: null,
      desktop: false,
      mapInert: false,
      ...over,
    } satisfies StageSelectionInput,
  };
}

describe('stageSelectionViews', () => {
  it('gives a phone the bottom sheet for the selection and nothing else', () => {
    const { args, describe: spy } = input();
    const views = stageSelectionViews(args);
    expect(views.phone?.title).toBe('aaa');
    expect(views.pinned).toBeNull();
    expect(views.hovered).toBeNull();
    expect(spy).toHaveBeenCalledWith(systemSelection('aaa'), {});
  });

  it('draws nothing on a phone while a sheet covers the map or nothing is selected', () => {
    expect(stageSelectionViews(input({ mapInert: true }).args).phone).toBeNull();
    expect(stageSelectionViews(input({ selection: null }).args).phone).toBeNull();
  });

  it('gives desktop a pinned card without a course button, and no bottom sheet', () => {
    const { args, describe: spy } = input({ desktop: true });
    const views = stageSelectionViews(args);
    expect(views.pinned?.title).toBe('aaa');
    expect(views.phone).toBeNull();
    expect(spy).toHaveBeenCalledWith(systemSelection('aaa'), { desktop: true });
  });

  it('previews a hovered star other than the selected one, read-only', () => {
    const { args, describe: spy } = input({ desktop: true, hoveredId: 'bbb' });
    expect(stageSelectionViews(args).hovered?.title).toBe('bbb');
    expect(spy).toHaveBeenCalledWith(systemSelection('bbb'), { preview: true, desktop: true });
  });

  it('keeps the pinned card when the pointer rests on the selected star or a body’s system', () => {
    expect(stageSelectionViews(input({ desktop: true, hoveredId: 'aaa' }).args).hovered).toBeNull();
    const body = input({
      desktop: true,
      hoveredId: 'sol',
      selection: bodySelection('sol', 'terra'),
    });
    expect(stageSelectionViews(body.args).hovered).toBeNull();
  });

  it('does not preview a hover on a phone', () => {
    expect(stageSelectionViews(input({ hoveredId: 'bbb' }).args).hovered).toBeNull();
  });
});
