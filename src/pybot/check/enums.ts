import { lookup } from '../../lib/records';
import { ELEMENT_ENUM } from './elementEnum';

/**
 * String-valued enum namespaces exposed from `pybot.v1` and `pybot.v1.enums`.
 * Each attribute resolves to a plain Python `str` at runtime while Check statically validates
 * every attribute name to prevent string typos (e.g. `Phase.STAR_SYSTEM_HUB`, `Element.Fe`).
 */

export const PHASE_ENUM: Readonly<Record<string, string>> = Object.freeze({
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
});

export const SAFETY_ENUM: Readonly<Record<string, string>> = Object.freeze({
  SAFE: 'Safe',
  UNSAFE: 'Unsafe',
});

export const PROBE_TIER_ENUM: Readonly<Record<string, string>> = Object.freeze({
  RECON_MK1: 'recon_mk1',
  RECON_MK2: 'recon_mk2',
  RECON_MK3: 'recon_mk3',
});

export const ENUM_NAMES: readonly string[] = Object.freeze([
  'Element',
  'Phase',
  'Safety',
  'ProbeTier',
]);

const ENUM_TABLES: Readonly<Record<string, Readonly<Record<string, string>>>> = Object.freeze({
  'pybot.v1.Element': ELEMENT_ENUM,
  'pybot.v1.Phase': PHASE_ENUM,
  'pybot.v1.Safety': SAFETY_ENUM,
  'pybot.v1.ProbeTier': PROBE_TIER_ENUM,
});

export const ENUM_MODULE_MEMBERS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  'pybot.v1.enums': ENUM_NAMES,
  'pybot.enums': ENUM_NAMES,
  'pybot.v1.Element': Object.freeze(Object.keys(ELEMENT_ENUM)),
  'pybot.v1.Phase': Object.freeze(Object.keys(PHASE_ENUM)),
  'pybot.v1.Safety': Object.freeze(Object.keys(SAFETY_ENUM)),
  'pybot.v1.ProbeTier': Object.freeze(Object.keys(PROBE_TIER_ENUM)),
  'pybot.v1.enums.Element': Object.freeze(Object.keys(ELEMENT_ENUM)),
  'pybot.v1.enums.Phase': Object.freeze(Object.keys(PHASE_ENUM)),
  'pybot.v1.enums.Safety': Object.freeze(Object.keys(SAFETY_ENUM)),
  'pybot.v1.enums.ProbeTier': Object.freeze(Object.keys(PROBE_TIER_ENUM)),
  'pybot.enums.Element': Object.freeze(Object.keys(ELEMENT_ENUM)),
  'pybot.enums.Phase': Object.freeze(Object.keys(PHASE_ENUM)),
  'pybot.enums.Safety': Object.freeze(Object.keys(SAFETY_ENUM)),
  'pybot.enums.ProbeTier': Object.freeze(Object.keys(PROBE_TIER_ENUM)),
});

export const ENUM_CANONICAL_ALIASES: Readonly<Record<string, string>> = Object.freeze({
  'pybot.enums': 'pybot.v1.enums',
  'pybot.v1.enums.Element': 'pybot.v1.Element',
  'pybot.v1.enums.Phase': 'pybot.v1.Phase',
  'pybot.v1.enums.Safety': 'pybot.v1.Safety',
  'pybot.v1.enums.ProbeTier': 'pybot.v1.ProbeTier',
  'pybot.enums.Element': 'pybot.v1.Element',
  'pybot.enums.Phase': 'pybot.v1.Phase',
  'pybot.enums.Safety': 'pybot.v1.Safety',
  'pybot.enums.ProbeTier': 'pybot.v1.ProbeTier',
});

export function isEnumModule(moduleName: string): boolean {
  return lookup(ENUM_TABLES, moduleName) !== undefined;
}

export function enumMemberValue(moduleName: string, attr: string): string | undefined {
  const table = lookup(ENUM_TABLES, moduleName);
  return table === undefined ? undefined : lookup(table, attr);
}
