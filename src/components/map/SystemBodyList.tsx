import { StatusBadge } from '@/components/elements/StatusBadge';
import type { SelectionBodiesView, SelectionBodyLine } from '@/lib/selectionSheetView';
import { ElementBadges } from './ElementBadges';

function BodyLine({ line }: { line: SelectionBodyLine }) {
  return (
    <li data-testid="system-body-line" className="space-y-0.5">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="min-w-0 truncate text-foreground">{line.name}</span>
        <span className="shrink-0 text-label text-muted-foreground">{line.kind}</span>
      </div>
      {line.elements ? (
        <ElementBadges elements={line.elements} />
      ) : (
        <StatusBadge tone="neutral" compact className="h-5 px-1.5">
          Not scanned
        </StatusBadge>
      )}
    </li>
  );
}

/** Every body of a star the player has been to: whether it is scanned and, if so, what it carries. */
export function SystemBodyList({ bodies }: { bodies: SelectionBodiesView | null }) {
  if (!bodies) return null;
  return (
    <section
      aria-label="Bodies"
      data-testid="system-body-list"
      className="space-y-1.5 border-t border-border pt-2"
    >
      <h3 className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-semibold text-foreground">Bodies</span>
        <span className="text-label text-muted-foreground">{bodies.summary}</span>
      </h3>
      <ul className="space-y-1.5">
        {bodies.lines.map((line) => (
          <BodyLine key={line.id} line={line} />
        ))}
      </ul>
    </section>
  );
}
