import { useLanderPainter, type LanderPainterOptions } from '@/hooks/useLanderPainter';

export interface LanderCanvasProps extends LanderPainterOptions {
  readonly label: string;
}

/** A canvas has no text, so `label` carries the live summary for assistive tech. */
export function LanderCanvas({ label, ...painter }: LanderCanvasProps) {
  const ref = useLanderPainter(painter);
  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={label}
      data-testid="lander-canvas"
      className="block h-full w-full object-contain"
    />
  );
}
