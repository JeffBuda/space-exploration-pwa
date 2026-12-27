/** `debug log`, `debug audit` and `debug snapshot`: lists the app hands the shell, as rows. */
import { formatDuration } from '../game';
import { viewOfRows } from './mapViews';
import { pageCount } from './render';
import { isoStamp } from './stamp';
import {
  MAX_SNAPSHOTS,
  NO_APP,
  type DebugHostData,
  type HostActionLine,
  type HostLogLine,
  type SnapshotInfo,
} from './hostTypes';
import type { DebugRow, DebugView, LogWhich, Parsed } from './types';

/** A list that reads oldest first opens on its last page, so the newest lines are the ones shown. */
function atEnd(view: DebugView): DebugView {
  return { ...view, page: pageCount(view) };
}

const logRow = (entry: HostLogLine): DebugRow => ({
  id: `#${String(entry.id)}`,
  name: entry.text,
  fields: { at: entry.at, label: entry.label },
});

const actionRow = (entry: HostActionLine): DebugRow => ({
  id: `#${String(entry.seq)}`,
  name: entry.type,
  fields: {
    at: entry.at,
    phase: entry.phases,
    ...(entry.detail === '' ? {} : { detail: entry.detail }),
  },
});

const TITLES: Readonly<Record<LogWhich, string>> = {
  all: 'Debug log',
  voice: 'Voice log',
  starbot: 'StarBot audit log',
  ui: 'UI log',
  other: 'Other log',
  actions: 'Action log',
};

export function logView(
  which: LogWhich,
  host: DebugHostData | null,
  line: string
): Parsed<DebugView> {
  if (host === null) return { ok: false, error: NO_APP };
  const title = TITLES[which];
  const columns = which === 'actions' ? ['at', 'phase', 'detail'] : ['at', 'label'];
  const rows =
    which === 'actions'
      ? host.actions.map((entry) => actionRow(entry))
      : host.log
          .filter((entry) => which === 'all' || entry.category === which)
          .map((entry) => logRow(entry));
  const shape = {
    one: 'line',
    many: 'lines',
    columns,
    header: `${title}, oldest first (it opens on the newest):`,
  };
  return { ok: true, value: atEnd(viewOfRows(shape, rows, line)) };
}

function snapshotRow(info: SnapshotInfo, slot: number): DebugRow {
  return {
    id: info.name,
    name: `saved ${isoStamp(info.savedAtMs)}`,
    fields: {
      slot,
      seed: info.seed,
      clock: formatDuration(info.elapsedSeconds),
      credits: info.credits,
      kb: Math.max(1, Math.round(info.bytes / 1024)),
    },
  };
}

export function snapshotsView(host: DebugHostData | null, line: string): Parsed<DebugView> {
  if (host === null) return { ok: false, error: NO_APP };
  const used = host.snapshots.length;
  const shape = {
    one: 'snapshot',
    many: 'snapshots',
    columns: ['slot', 'seed', 'clock', 'credits', 'kb'],
    header: `${String(used)} of ${String(MAX_SNAPSHOTS)} snapshot slots used. Save with "debug snapshot save <name>", restore with "debug snapshot load <name>".`,
  };
  return {
    ok: true,
    value: viewOfRows(
      shape,
      host.snapshots.map((info, slot) => snapshotRow(info, slot)),
      line
    ),
  };
}
