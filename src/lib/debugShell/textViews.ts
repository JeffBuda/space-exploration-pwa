/** `debug seed`, `debug device` and `debug report`: plain lines a tester can read aloud or paste into a bug report. */
import type { GameState } from '@/engine/gameStateMachine.types';
import { formatDuration } from '../game';
import { viewOfRows } from './mapViews';
import { NO_APP, type DebugHostData, type DeviceInfo } from './hostTypes';
import type { DebugRow, DebugView, Parsed } from './types';

function textView(lines: readonly string[], header: string, line: string): DebugView {
  const rows = lines.map((text, at): DebugRow => ({
    id: `l${String(at + 1)}`,
    name: text,
    fields: {},
  }));
  return viewOfRows(
    { one: 'line', many: 'lines', columns: [], layout: 'tree', header },
    rows,
    line
  );
}

const count = (record: object): number => Object.keys(record).length;

export function seedView(state: GameState, line: string): DebugView {
  const ports = Object.values(state.universeNodes).filter((node) => node.hasSpaceport).length;
  const lines = [
    `seed: ${state.originalSeed}`,
    `sector: ${String(count(state.universeNodes))} systems, ${String(state.universeEdges.length)} lanes, ${String(ports)} ports, ${String(Object.values(state.universeBodies).flat().length)} bodies`,
    `clock: ${formatDuration(state.elapsedSeconds)}, phase ${state.gamePhase}`,
    'To start a run from a seed, say "debug new run seed <seed>". It asks first, because it erases this run.',
  ];
  return textView(lines, 'Seed:', line);
}

const px = (value: number): string => String(Math.round(value * 10) / 10);

function deviceLines(device: DeviceInfo): readonly string[] {
  const { viewport, visualViewport: visual, screen, safeArea: inset } = device;
  const persisted =
    device.storagePersisted === null
      ? 'unknown'
      : device.storagePersisted
        ? 'persisted'
        : 'not persisted';
  return [
    `viewport: ${px(viewport.width)} x ${px(viewport.height)}`,
    visual === null
      ? 'visual viewport: not available'
      : `visual viewport: ${px(visual.width)} x ${px(visual.height)}, top ${px(visual.offsetTop)}, left ${px(visual.offsetLeft)}, scale ${px(visual.scale)}`,
    `screen: ${px(screen.width)} x ${px(screen.height)} at ${px(screen.pixelRatio)}x`,
    `safe area: top ${px(inset.top)}, right ${px(inset.right)}, bottom ${px(inset.bottom)}, left ${px(inset.left)}`,
    `keyboard: ${device.keyboardOpen ? 'open' : 'closed'}`,
    `display mode: ${device.displayMode}`,
    `service worker: ${device.serviceWorker}`,
    `storage: ${persisted}`,
    `online: ${device.online ? 'yes' : 'no'}`,
    `language: ${device.language}, time zone ${device.timeZone}`,
    `agent: ${device.userAgent}`,
  ];
}

export function deviceView(host: DebugHostData | null, line: string): Parsed<DebugView> {
  if (host?.device == null) return { ok: false, error: NO_APP };
  return { ok: true, value: textView(deviceLines(host.device), 'Device:', line) };
}

const LAST_ACTIONS = 20;
const LAST_CHAT = 12;
const LAST_LOG = 20;

function runLines(state: GameState, host: DebugHostData): readonly string[] {
  const flying = state.activeProbes.length;
  return [
    `app: v${host.appVersion}, seed ${state.originalSeed}`,
    `phase: ${state.gamePhase}, at ${state.currentLocationId}, clock ${formatDuration(state.elapsedSeconds)}`,
    `credits ${String(state.credits)}, energy ${String(state.currentEnergy)} of ${String(state.maxEnergy)}`,
    `debug commands used: ${state.debug.commandUsed ? 'yes' : 'no'}`,
    `holdings: ${String(state.colonies.length)} colonies, ${String((state.hackBots ?? []).length)} freighters, ${String(flying)} probes in flight, ${String(state.activeContracts.length)} contracts, ${String((state.notesDocs ?? []).length)} notes`,
    `map: ${String(state.revealedNodeIds.length)} of ${String(count(state.universeNodes))} systems revealed, ${String(state.scannedSystemIds.length)} scanned, ${String(state.visitedSystemIds.length)} visited`,
  ];
}

const section = (title: string, lines: readonly string[]): readonly string[] => [
  `--- ${title} ---`,
  ...(lines.length === 0 ? ['(none)'] : lines),
];

/** Everything a bug report needs, in one pasteable result. */
export function reportView(
  state: GameState,
  host: DebugHostData | null,
  chat: readonly string[],
  line: string
): Parsed<DebugView> {
  if (host === null) return { ok: false, error: NO_APP };
  const lines = [
    ...runLines(state, host),
    ...section('device', host.device === null ? [] : deviceLines(host.device)),
    ...section(
      `last ${String(LAST_ACTIONS)} actions`,
      host.actions
        .slice(-LAST_ACTIONS)
        .map((a) => `${a.at} ${a.type} ${a.phases} ${a.detail}`.trim())
    ),
    ...section(`last ${String(LAST_CHAT)} chat lines`, chat.slice(-LAST_CHAT)),
    ...section(
      `last ${String(LAST_LOG)} debug log lines`,
      host.log.slice(-LAST_LOG).map((entry) => `${entry.at} [${entry.label}] ${entry.text}`)
    ),
  ];
  return { ok: true, value: textView(lines, 'Bug report:', line) };
}
