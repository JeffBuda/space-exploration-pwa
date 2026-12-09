import { useMemo } from 'react';
import type { MinigameKind, Params } from '@/engine/minigames/minigame.types';
import { resolveParams, type ParamSpec } from '@/engine/minigames/params';
import { MINIGAME_DEFS } from '@/minigames';
import { MinigameSandbox } from '@/minigames/host/MinigameSandbox';
import { MINIGAME_UIS } from '@/minigames/ui.index';
import { lookup } from '@/lib/records';
import type { SandboxArgs, SandboxStoryOptions } from './sandboxTypes';

const DEFAULT_SEED = 'story';

function paramsFrom(specs: readonly ParamSpec[], args: SandboxArgs): Params {
  const overrides = Object.fromEntries(
    specs.flatMap((spec) => {
      const value = Number(lookup(args, spec.id));
      return Number.isFinite(value) ? [[spec.id, value] as const] : [];
    })
  );
  return resolveParams(specs, overrides);
}

export interface SandboxHarnessProps {
  readonly kind: MinigameKind;
  readonly args: SandboxArgs;
  readonly options: SandboxStoryOptions;
}

/** Plays a game's sandbox under the story's args; a new seed or parameter starts a fresh run. */
export function SandboxHarness({ kind, args, options }: SandboxHarnessProps) {
  const binding = MINIGAME_DEFS[kind];
  const ui = lookup(MINIGAME_UIS, kind);
  const params = useMemo(() => paramsFrom(binding.params, args), [binding, args]);
  const seed = typeof args.seed === 'string' ? args.seed : DEFAULT_SEED;
  if (!ui) return null;
  return (
    <MinigameSandbox
      key={`${seed}|${JSON.stringify(params)}`}
      game={{ binding, ui, ...options }}
      seed={seed}
      params={params}
    />
  );
}
