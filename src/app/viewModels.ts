import { lookup } from '@/lib/records';
import { noop } from '@/lib/noop';
import type { GameState } from '@/engine/gameStateMachine';
import { GAME_CONSTANTS } from '@/engine/constants';
import { type OfflineResolution } from '@/engine/offlineProgression';
import type { StarNode } from '@/engine/mapTypes';
import type {
  CelestialBody as EngineCelestialBody,
  ExpiredContractNotice,
  GameDispatch,
} from '@/engine/gameStateMachine.types';
import type { LogEntry as LogEntryRecord } from '@/lib/logStorage';
import { cycleDurationForRarity, getElementBySymbol, type CelestialBody } from '@/lib/game';
import { resolveHudTitle } from '@/lib/hudTitle';
import { presentationOf } from '@/game/minigamePresentation';
import { type WelcomeBackExpiredContract } from '@/components/screens/WelcomeBackModal';
import type { GameTabProps } from '@/components/layout/drawer/GameTab';
import { formatLogEntry, type LogEntry, type LogNames } from '@/components/layout/drawer/logFormat';
import type { HelpBarAlert } from '@/components/elements/HelpBar';
import { formatRoute, type SystemNameResolver } from '@/lib/contractView';
import { type ProbesView } from '@/lib/probeView';
import { downloadTextFile } from '@/lib/downloadFile';

/** Player-facing Log rows for the raw transition log; noise entries (taps, toggles) drop out. */
export function buildLogEntries(entries: readonly LogEntryRecord[], names: LogNames): LogEntry[] {
  return entries.flatMap((entry) => {
    const row = formatLogEntry(
      { ...entry, action: entry.action as { type: string; payload?: Record<string, unknown> } },
      names
    );
    return row ? [row] : [];
  });
}

/** Orbital scan progress (0-100) from the engine's remaining-seconds timer. */
export function scanProgressPercent(scanned: boolean, remainingSeconds: number): number {
  if (scanned) return 100;
  const total = GAME_CONSTANTS.BODY_SCAN_DURATION_SECONDS;
  return Math.round(Math.min(1, Math.max(0, 1 - remainingSeconds / total)) * 100);
}

/** Landing descent progress (0-100) from the engine's remaining-seconds timer. */
export function descentProgressPercent(totalSeconds: number, remainingSeconds: number): number {
  if (totalSeconds <= 0) return 100;
  return Math.round(Math.min(1, Math.max(0, 1 - remainingSeconds / totalSeconds)) * 100);
}

export function cargoSlots(cargo: Readonly<Record<string, number>>) {
  return Object.entries(cargo).map(([symbol, quantity]) => ({ symbol, quantity }));
}

export function totalCargoUnits(cargo: Readonly<Record<string, number>>): number {
  return Object.values(cargo).reduce((sum, qty) => sum + qty, 0);
}

/** Map an engine celestial body to the screen-layer body shape. */
export function toScreenBody(body: EngineCelestialBody, scanned: boolean): CelestialBody {
  return {
    id: body.id,
    name: body.name,
    type: body.kind,
    parentBodyId: body.parentBodyId,
    safety: body.safety === 'Safe' ? 'safe' : 'unsafe',
    preScanHints: [...body.resourceHints],
    scanned,
    minableElements: body.minableElements.map((symbol) => {
      const element = getElementBySymbol(symbol);
      return {
        symbol,
        extractionDuration: element ? cycleDurationForRarity(element.rarity) : 30,
      };
    }),
    landingDuration: body.kind === 'moon' ? 10 : 20,
  };
}

/** Lookup of a system's celestial bodies by id (minables populated post-scan). */
export function buildBodyMap(
  bodies: readonly EngineCelestialBody[],
  scannedBodyIds: readonly string[]
): Record<string, CelestialBody> {
  const map: Record<string, CelestialBody> = {};
  for (const body of bodies) {
    map[body.id] = toScreenBody(body, scannedBodyIds.includes(body.id));
  }
  return map;
}

export function toProbeAlert({ report }: ProbesView): HelpBarAlert | undefined {
  return report ? { ...report, variant: 'probe' } : undefined;
}

export function resolveShellHudTitle(
  state: GameState,
  locationName: string,
  mapNodes: Record<string, StarNode>,
  bodyName?: string
): string {
  const hop = state.activeHop;
  return resolveHudTitle({
    gamePhase: state.gamePhase,
    locationName,
    hopFromName: hop ? (lookup(mapNodes, hop.fromNodeId)?.name ?? hop.fromNodeId) : undefined,
    hopToName: hop ? (lookup(mapNodes, hop.toNodeId)?.name ?? hop.toNodeId) : undefined,
    bodyName,
    minigameTitle: presentationOf(state.minigames.active?.kind ?? '')?.title,
  });
}

/** Download a serialized save as a `.json` file (Export Save). */
export function downloadSaveFile(json: string): void {
  downloadTextFile('space-idle-save.json', json, 'application/json');
}

export function buildGameTabCallbacks(
  dispatch: GameDispatch,
  exportSaveGame: () => string,
  importSave: (json: string) => unknown
): GameTabProps {
  return {
    onViewGuide: noop,
    onInstallGuide: noop,
    onForceUpdate: noop,
    onExportSave: () => downloadSaveFile(exportSaveGame()),
    onImportSave: (json) => {
      void importSave(json);
    },
    onNewRun: () => dispatch({ type: 'RESET_NEW_RUN' }),
  };
}

export function resolveWelcomeBackLine1(
  mapNodes: Record<string, StarNode>,
  resolution: OfflineResolution
): string {
  const { summary } = resolution;
  if (summary.mined) return `+${summary.mined.units} ${summary.mined.name} mined`;
  if (summary.arrivedAt) {
    const node = lookup(mapNodes, summary.arrivedAt);
    return `Arrived at ${node?.name ?? summary.arrivedAt}`;
  }
  if (summary.transitRemainingSeconds === undefined && summary.expiredContracts?.length) {
    return 'Contracts timed out while you were away';
  }
  return 'Transit progress updated';
}

export function toWelcomeBackExpired(
  notices: readonly ExpiredContractNotice[] | undefined,
  nameOf: SystemNameResolver
): WelcomeBackExpiredContract[] {
  return (notices ?? []).map((notice) => ({
    id: `${notice.id}@${notice.expiredAtTick}`,
    title: notice.title,
    route: formatRoute(notice, nameOf),
    depositCredits: notice.depositCredits,
    bidCredits: notice.bidCredits,
  }));
}
