/** Where finished attempts are kept and how they are exported: the log ring, wired to the games' judges. */
import type { MinigameKind, MinigameTuning } from '@/engine/minigames/minigame.types';
import { resolveParams } from '@/engine/minigames/params';
import { MINIGAME_DEFS } from '@/minigames';
import type { MinigameLogSink } from '@/minigames/host/hostTypes';
import { readDeviceInfo } from '@/lib/deviceInfo';
import { MINIGAME_GOLDEN_HASH } from '@/lib/minigameGolden';
import {
  buildMinigameLogExport,
  minigameExportFileName,
  type AttemptMode,
  type DeviceInfo,
} from '@/lib/minigameLogExport';
import { createMinigameLogStore, type MinigameLogStore } from '@/lib/minigameLogStore';
import { presentationOf } from './minigamePresentation';

const logStore = createMinigameLogStore();

/** A sink that files every finished attempt in `store` under its game; a failed write is dropped. */
export function createMinigameLogSink(
  store: MinigameLogStore,
  mode: AttemptMode,
  now: () => string = () => new Date().toISOString()
): MinigameLogSink {
  return {
    record: ({ kind, key, params, course, log }) => {
      store.append(kind, { at: now(), key, mode, params, course, log }).catch(() => undefined);
    },
  };
}

/** One sink per mode, so the container's props stay stable between renders. */
export const MINIGAME_LOG_SINKS: Readonly<Record<AttemptMode, MinigameLogSink>> = {
  LIVE: createMinigameLogSink(logStore, 'LIVE'),
  PRACTICE: createMinigameLogSink(logStore, 'PRACTICE'),
  SANDBOX: createMinigameLogSink(logStore, 'SANDBOX'),
};

/** The export file of the game `kind`, built now from the ring so a tap only has to hand it over. */
export async function prepareMinigameLogExport(
  kind: MinigameKind,
  tuning: MinigameTuning,
  store: MinigameLogStore = logStore,
  device: () => DeviceInfo = readDeviceInfo
): Promise<File> {
  const binding = MINIGAME_DEFS[kind];
  const name = presentationOf(kind)?.title ?? kind;
  const exportedAt = new Date().toISOString();
  const attempts = await store.read(kind);
  const overrides = tuning[kind] ?? {};
  const body = buildMinigameLogExport({
    exportedAt,
    goldenHash: MINIGAME_GOLDEN_HASH,
    device: device(),
    game: { id: kind, name, simRevision: binding.simRevision },
    defaults: binding.defaultParams,
    overrides: resolveOverrides(kind, overrides),
    attempts,
    judge: (attempt) =>
      binding.judge(attempt.key, attempt.log, { params: attempt.params, course: attempt.course }),
  });
  return new File([JSON.stringify(body, null, 2)], minigameExportFileName(name, exportedAt), {
    type: 'application/json',
  });
}

function resolveOverrides(kind: MinigameKind, overrides: Record<string, number>) {
  const specs = MINIGAME_DEFS[kind].params;
  const defaults = MINIGAME_DEFS[kind].defaultParams;
  const resolved = resolveParams(specs, overrides);
  return Object.fromEntries(
    Object.entries(resolved).filter(([id, value]) => value !== defaults[id])
  );
}
