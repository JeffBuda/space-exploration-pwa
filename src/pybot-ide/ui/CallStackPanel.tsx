import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import type { DebugFrame } from '@/pybot/vm/debugTypes';
import type { IdeElement } from './element';

interface CallStackPanelProps {
  readonly frames: readonly DebugFrame[];
  readonly selectedIndex: number;
  readonly scriptName: string;
  readonly onSelectFrame: (index: number) => void;
}

interface IndexedFrame {
  readonly frame: DebugFrame;
  readonly index: number;
  readonly depthRank: number;
}

function topDownFrames(frames: readonly DebugFrame[]): readonly IndexedFrame[] {
  return frames
    .map((frame, index) => ({
      frame,
      index,
      depthRank: frames.length - 1 - index,
    }))
    .reduceRight<readonly IndexedFrame[]>((acc, item) => [...acc, item], []);
}

function FrameRow({
  entry,
  selected,
  scriptName,
  onSelectFrame,
}: {
  readonly entry: IndexedFrame;
  readonly selected: boolean;
  readonly scriptName: string;
  readonly onSelectFrame: (index: number) => void;
}): IdeElement {
  const { frame, index, depthRank } = entry;
  return (
    <li>
      <ActionButton
        variant={selected ? 'secondary' : 'ghost'}
        size="sm"
        aria-current={selected ? 'true' : undefined}
        className="w-full justify-start font-mono text-xs"
        onClick={() => {
          onSelectFrame(index);
        }}
      >
        {`#${depthRank} ${frame.name} — ${scriptName}:L${frame.line}:${frame.col}`}
      </ActionButton>
    </li>
  );
}

export function CallStackPanel({
  frames,
  selectedIndex,
  scriptName,
  onSelectFrame,
}: CallStackPanelProps): IdeElement {
  const ordered = topDownFrames(frames);
  return (
    <section
      aria-label="Call Stack"
      className="flex flex-col gap-1.5 overflow-auto px-3 py-2 text-sm"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold">Call Stack</h2>
        <StatusBadge tone="neutral" compact>
          {`${frames.length} frame${frames.length === 1 ? '' : 's'}`}
        </StatusBadge>
      </div>
      {ordered.length === 0 ? (
        <p className="text-xs text-muted-foreground">No active call stack.</p>
      ) : (
        <ol aria-label="Active frames" className="flex flex-col gap-1">
          {ordered.map((entry) => (
            <FrameRow
              key={`${entry.frame.name}:${entry.frame.line}:${entry.frame.col}:${entry.index}`}
              entry={entry}
              selected={entry.index === selectedIndex}
              scriptName={scriptName}
              onSelectFrame={onSelectFrame}
            />
          ))}
        </ol>
      )}
    </section>
  );
}
