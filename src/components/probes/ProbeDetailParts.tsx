import type { ReactNode } from 'react';
import { ProbeLogLevelBadge } from './ProbeLogLevelBadge';
import type { ProbeDetailView } from '@/lib/probeFleetView';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="space-y-1">
      <h3 className="text-xs font-medium text-secondary-foreground">{title}</h3>
      {children}
    </section>
  );
}

function NameList({ label, names }: { label: string; names: readonly string[] }) {
  if (names.length === 0) return null;
  return (
    <p className="text-sm text-foreground">
      <span className="font-medium">{label}: </span>
      {names.join(', ')}
    </p>
  );
}

/** What the probe found: the counts, and the names when the probe recorded them. */
export function FindingsSection({ detail }: { detail: ProbeDetailView }) {
  const { findings, counts } = detail;
  return (
    <Section title="Found">
      <p className="text-sm text-muted-foreground">{counts}</p>
      {findings === null ? (
        <p className="text-label text-muted-foreground">
          This probe left before findings were recorded, so only the counts are known.
        </p>
      ) : (
        <>
          <NameList label="Systems" names={findings.systems} />
          <NameList label="Bodies" names={findings.bodies} />
          <NameList label="Elements" names={findings.elements} />
        </>
      )}
    </Section>
  );
}

/** The systems the probe has been at, in order. */
export function RouteSection({ route }: { route: readonly string[] }) {
  return (
    <Section title="Route">
      <ol className="list-inside list-decimal text-sm text-foreground">
        {route.map((system, index) => (
          <li key={`${String(index)}-${system}`}>{system}</li>
        ))}
      </ol>
    </Section>
  );
}

/** The probe's own log, newest first, each line tagged with its game time. */
export function LogSection({ logs }: { logs: ProbeDetailView['logs'] }) {
  return (
    <Section title="Probe log">
      {logs.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing logged.</p>
      ) : (
        <ul className="space-y-1">
          {logs.map((line, index) => (
            <li
              key={`${String(index)}-${line.time}`}
              data-testid="probe-log-line"
              className="rounded-lg border border-border bg-muted/30 p-2 text-xs"
            >
              <span className="flex items-center justify-between gap-2">
                <span className="font-mono text-muted-foreground">{line.time}</span>
                <ProbeLogLevelBadge level={line.level} />
              </span>
              <span className="mt-1 block font-medium text-foreground">{line.message}</span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
