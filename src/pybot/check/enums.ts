import type { GamePhase } from '@/engine/gameStateMachine.types';
import type {
  ProbeDirection,
  ProbeRetireReason,
  ProbeStatus,
  ProbeTierId,
} from '@/engine/probe.types';
import { MINIGAME_KINDS } from '@/engine/minigames/minigame.types';
import type { ObservedBody } from '@/playkit/types';
import { lookup } from '../../lib/records';
import { verbNames } from '../verbs/table';
import { ELEMENT_ENUM } from './elementEnum';

/**
 * String-valued enum namespaces exposed from `pybot.v1` and `pybot.v1.enums`. Each member resolves to a plain `str` at
 * runtime (`Phase.IN_TRANSIT == "IN_TRANSIT"`), while Check validates every member name to prevent string typos.
 * Each table is checked against the engine's own union (`satisfies`), so a value the engine lacks, or one it gained,
 * fails `tsc`.
 */
type MembersOf<V extends string> = { readonly [K in V as Uppercase<K>]: K };

export const PHASE_ENUM = Object.freeze({
  INSTALL_GATE: 'INSTALL_GATE',
  STAR_SYSTEM_HUB: 'STAR_SYSTEM_HUB',
  SPACEPORT_WELCOME: 'SPACEPORT_WELCOME',
  SPACEPORT_MARKET: 'SPACEPORT_MARKET',
  SPACEPORT_JOB_BOARD: 'SPACEPORT_JOB_BOARD',
  SPACEPORT_BANK: 'SPACEPORT_BANK',
  IN_TRANSIT: 'IN_TRANSIT',
  PIRATE_LOSS: 'PIRATE_LOSS',
  ORBITING_BODY: 'ORBITING_BODY',
  MINIGAME: 'MINIGAME',
  LANDED_MINING: 'LANDED_MINING',
  END_GAME: 'END_GAME',
} satisfies MembersOf<GamePhase>);

export const SAFETY_ENUM = Object.freeze({
  SAFE: 'Safe',
  UNSAFE: 'Unsafe',
} satisfies MembersOf<NonNullable<ObservedBody['safety']>>);

export const PROBE_TIER_ENUM = Object.freeze({
  RECON_MK1: 'recon_mk1',
  RECON_MK2: 'recon_mk2',
  RECON_MK3: 'recon_mk3',
} satisfies MembersOf<ProbeTierId>);

export const DIRECTION_ENUM = Object.freeze({
  N: 'N',
  NE: 'NE',
  E: 'E',
  SE: 'SE',
  S: 'S',
  SW: 'SW',
  W: 'W',
  NW: 'NW',
} satisfies MembersOf<ProbeDirection>);

export const BODY_KIND_ENUM = Object.freeze({
  PLANET: 'planet',
  MOON: 'moon',
} satisfies MembersOf<ObservedBody['kind']>);

export const PROBE_STATUS_ENUM = Object.freeze({
  ACTIVE: 'active',
  TRAVELING: 'traveling',
  FAULTED: 'faulted',
} satisfies MembersOf<ProbeStatus>);

export const RETIRE_REASON_ENUM = Object.freeze({
  OUT_OF_RANGE: 'out_of_range',
  DEAD_END: 'dead_end',
} satisfies MembersOf<ProbeRetireReason>);

/** One name per player verb (API.md section 1), so `legal` and `is_legal_action` take the same strings. */
export const VERB_ENUM: Readonly<Record<string, string>> = Object.freeze(
  Object.fromEntries(verbNames().map((name) => [name.toUpperCase(), name] as const))
);

/** One member per minigame kind, read from the registry: a new game needs no edit here. */
export const MINIGAME_KIND_ENUM: Readonly<Record<string, string>> = Object.freeze(
  Object.fromEntries(MINIGAME_KINDS.map((kind) => [kind, kind] as const))
);

/** Which capability a script needs to import an enum: the members every script may read, or one script target only. */
export type EnumTarget = 'ship' | 'probe' | 'shared';

interface EnumDeclaration {
  readonly name: string;
  readonly members: Readonly<Record<string, string>>;
  readonly target: EnumTarget;
}

const ENUM_DECLARATIONS: readonly EnumDeclaration[] = Object.freeze([
  { name: 'Element', members: ELEMENT_ENUM, target: 'shared' },
  { name: 'Phase', members: PHASE_ENUM, target: 'shared' },
  { name: 'Safety', members: SAFETY_ENUM, target: 'shared' },
  { name: 'ProbeTier', members: PROBE_TIER_ENUM, target: 'shared' },
  { name: 'Direction', members: DIRECTION_ENUM, target: 'shared' },
  { name: 'BodyKind', members: BODY_KIND_ENUM, target: 'shared' },
  { name: 'MinigameKind', members: MINIGAME_KIND_ENUM, target: 'shared' },
  { name: 'Verb', members: VERB_ENUM, target: 'ship' },
  { name: 'RetireReason', members: RETIRE_REASON_ENUM, target: 'ship' },
  { name: 'ProbeStatus', members: PROBE_STATUS_ENUM, target: 'probe' },
]);

export const ENUM_NAMES: readonly string[] = Object.freeze(
  ENUM_DECLARATIONS.map((declaration) => declaration.name)
);

const ENUM_TABLES: Readonly<Record<string, Readonly<Record<string, string>>>> = Object.freeze(
  Object.fromEntries(
    ENUM_DECLARATIONS.map(
      (declaration) => [`pybot.v1.${declaration.name}`, declaration.members] as const
    )
  )
);

export const ENUM_MODULE_MEMBERS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  'pybot.v1.enums': ENUM_NAMES,
  ...Object.fromEntries(
    ENUM_DECLARATIONS.map(
      (declaration) =>
        [`pybot.v1.${declaration.name}`, Object.freeze(Object.keys(declaration.members))] as const
    )
  ),
});

export function isEnumModule(moduleName: string): boolean {
  return lookup(ENUM_TABLES, moduleName) !== undefined;
}

export function enumMemberValue(moduleName: string, attr: string): string | undefined {
  const table = lookup(ENUM_TABLES, moduleName);
  return table === undefined ? undefined : lookup(table, attr);
}

/** The target an enum belongs to, by its name in `pybot.v1`; undefined when `name` is not an enum. */
export function enumTargetOf(name: string): EnumTarget | undefined {
  return ENUM_DECLARATIONS.find((declaration) => declaration.name === name)?.target;
}
