import { useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { moveBoundary, sharesOf } from '../layout/splitMath';
import type { IdeElement } from './element';

export interface SplitPane {
  readonly id: string;
  /** Starting size relative to the other panes. */
  readonly weight: number;
  readonly node: ReactNode;
}

interface SplitGroupProps {
  readonly direction: 'row' | 'column';
  /** Names the splitter for assistive tech, e.g. "Editor and state". */
  readonly label: string;
  readonly panes: readonly SplitPane[];
}

type Direction = SplitGroupProps['direction'];

const KEY_STEP = 0.02;
const KEY_STEP_BIG = 0.1;
const GRIPPER_PX = 8;

function arrowKeys(direction: Direction): { readonly less: string; readonly more: string } {
  return direction === 'row'
    ? { less: 'ArrowLeft', more: 'ArrowRight' }
    : { less: 'ArrowUp', more: 'ArrowDown' };
}

const gripperClass = (direction: Direction): string =>
  direction === 'row'
    ? 'h-auto w-2 cursor-col-resize self-stretch'
    : 'h-2 w-auto cursor-row-resize self-stretch lg:max-w-none';

interface GripperProps {
  readonly direction: Direction;
  readonly label: string;
  readonly onMove: (delta: number) => void;
  readonly onReset: () => void;
}

/** The pointer's movement along the split, as a share of the room the panes have. */
function dragShare(event: PointerEvent<HTMLElement>, direction: Direction): number {
  const box = event.currentTarget.parentElement?.getBoundingClientRect();
  const room = (direction === 'row' ? box?.width : box?.height) ?? 0;
  const moved = direction === 'row' ? event.movementX : event.movementY;
  return room > GRIPPER_PX * 2 ? moved / (room - GRIPPER_PX * 2) : 0;
}

function keyDelta(event: KeyboardEvent<HTMLElement>, direction: Direction): number {
  const step = event.shiftKey ? KEY_STEP_BIG : KEY_STEP;
  const keys = arrowKeys(direction);
  if (event.key === keys.less) return -step;
  return event.key === keys.more ? step : 0;
}

function Gripper({ direction, label, onMove, onReset }: GripperProps): IdeElement {
  return (
    <ActionButton
      variant="ghost"
      size="sm"
      aria-label={label}
      title="Drag to resize, arrow keys to nudge, double-click to reset"
      className={`min-h-0 min-w-0 shrink-0 touch-none rounded-none bg-border p-0 hover:bg-primary/60 focus-visible:bg-primary ${gripperClass(direction)}`}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId))
          onMove(dragShare(event, direction));
      }}
      onDoubleClick={onReset}
      onKeyDown={(event) => {
        const delta = keyDelta(event, direction);
        if (delta === 0) return;
        event.preventDefault();
        onMove(delta);
      }}
    />
  );
}

function SplitSlot({
  pane,
  share,
  children,
}: {
  readonly pane: SplitPane;
  readonly share: number;
  readonly children: ReactNode;
}): IdeElement {
  return (
    <>
      <div
        data-pane={pane.id}
        style={{ flexGrow: share, flexBasis: 0 }}
        className="flex min-h-0 min-w-0 flex-col overflow-hidden"
      >
        {pane.node}
      </div>
      {children}
    </>
  );
}

/** A row or column of panes with a draggable, keyboard-operable gripper between each pair. */
export function SplitGroup({ direction, label, panes }: SplitGroupProps): IdeElement {
  const initial = sharesOf(panes.map((pane) => pane.weight));
  const [shares, setShares] = useState(initial);
  return (
    <div className={`flex min-h-0 min-w-0 flex-1 ${direction === 'row' ? 'flex-row' : 'flex-col'}`}>
      {panes.map((pane, index): IdeElement => (
        <SplitSlot key={pane.id} pane={pane} share={shares[index] ?? 0}>
          {index < panes.length - 1 ? (
            <Gripper
              direction={direction}
              label={`${label}: resize ${pane.id}`}
              onMove={(delta) => {
                setShares((current) => moveBoundary(current, index, delta));
              }}
              onReset={() => {
                setShares(initial);
              }}
            />
          ) : null}
        </SplitSlot>
      ))}
    </div>
  );
}
