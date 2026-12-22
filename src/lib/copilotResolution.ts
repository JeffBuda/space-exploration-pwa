/**
 * Argument resolution for the Ship Co-Pilot parser: a verb and its argument tokens become a
 * canonical command, or the reason they cannot. Split out of `shipCopilotParser` so the
 * pipeline file stays within its size budget. Pure: no state change.
 */
import { lookup } from '@/lib/records';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { ProbeDirection, ProbeTierId } from '@/engine/probe.types';
import { miningPrompt } from './copilotMiningPrompt';
import { parseSpokenNumber, quantityFromTokens } from './copilotSpokenNumbers';
import { SUBJECTLESS_KINDS, subjectlessTargetError } from './copilotSubjectless';
import {
  bodyCandidates,
  elementCandidates,
  listNames,
  systemCandidates,
  targetText,
} from './copilotTargetScope';
import { resolveBodyInfo, resolveNamedBody } from './copilotBodyResolution';
import {
  ELEMENT_LABELS,
  resolveTarget,
  SYSTEM_LABELS,
  type Failure,
  type Target,
} from './copilotTargetReply';
import { nextHops } from './copilotNavHops';
import type { VerbKind } from './copilotVerbSelection';
import { extractProbeTier } from './copilotProbeTiers';
import {
  DIRECTION_WORDS,
  FILE_FLAGS,
  FILE_SAVE_WORDS,
  MAX_TRADE_QUANTITY,
  PROBE_WORDS,
  WAIT_UNIT_SECONDS,
} from './copilotVocabulary';
import type { CopilotCommand } from './copilotTypes';
import type { MatchVia } from './copilotMatch';

const FILE_SAVE_REFUSAL = 'I can only save the chat log as a file. Say "save" to download it.';

/** A resolved command, plus the auto-correction note when a typo was matched. */
export interface Resolution {
  readonly command: CopilotCommand;
  readonly note: string | null;
  /** How the target matched, when the command named one: a typo match asks first. */
  readonly resolvedVia?: MatchVia;
}

/** A resolved body answer as a command resolution, carrying how the body matched. */
function resolutionFromBody(body: {
  readonly command: { readonly kind: 'body_info'; readonly bodyId: string };
  readonly note: string | null;
  readonly via: MatchVia;
}): Resolution {
  return { command: body.command, note: body.note, resolvedVia: body.via };
}

export type Resolved = Resolution | Failure;

/** "add 2": the second entry of the numbered next hops, which the last course reply printed. */
function resolveHopPick(position: number, state: GameState): Resolved {
  const hop = position >= 1 ? nextHops(state).at(position - 1) : undefined;
  if (hop === undefined) {
    return { error: `There is no #${position} in the next hops. Say "next" to list them.` };
  }
  return { command: { kind: 'select', systemId: hop.id }, note: null };
}

function resolveSystemCommand(
  kind: 'select' | 'deselect' | 'info',
  args: readonly string[],
  state: GameState,
  preferBody = false
): Resolved {
  const query = targetText(args);
  if (query === '') {
    if (kind === 'deselect') return { command: { kind: 'undo' }, note: null };
    if (kind === 'info')
      return { command: { kind, systemId: state.currentLocationId }, note: null };
    return { error: 'Which system? For example: "select <system>".' };
  }
  if (kind === 'select' && /^\d+$/.test(query)) return resolveHopPick(Number(query), state);
  const body = kind === 'info' ? resolveBodyInfo(query, state) : null;
  if (body && preferBody) return 'command' in body ? resolutionFromBody(body) : body;
  const target = resolveTarget(query, systemCandidates(state), SYSTEM_LABELS);
  if (!('error' in target))
    return {
      command: { kind, systemId: target.value },
      note: target.note,
      resolvedVia: target.via,
    };
  if (body && 'command' in body) return resolutionFromBody(body);
  return body ?? target;
}

/**
 * `orbit <body>`: the ship's own system is searched first, then the other revealed systems,
 * so an unrevealed body can never be matched. A body elsewhere is resolved and the flight
 * planner explains where it is.
 */
function resolveOrbit(args: readonly string[], state: GameState): Resolved {
  const query = targetText(args);
  if (query === '') {
    const names = bodyCandidates([state.currentLocationId], state).map((c) => c.keys[1]);
    return { error: `Which body? Bodies here: ${listNames(names)}.` };
  }
  const named = resolveNamedBody(query, state);
  if (named.status === 'match')
    return {
      command: { kind: 'orbit', bodyId: named.bodyId },
      note: named.note,
      resolvedVia: named.via,
    };
  if (named.status === 'ambiguous')
    return { error: named.error, ambiguity: { query: named.query, choices: named.choices } };
  return { error: named.missing };
}

function resolveElement(query: string): Target {
  if (query === '') return { error: 'Which element? Use a name or symbol, e.g. "iron" or "Fe".' };
  return resolveTarget(query, elementCandidates(), ELEMENT_LABELS);
}

function resolveMine(args: readonly string[], state: GameState): Resolved {
  const query = targetText(args, true);
  if (query === '') return miningPrompt(state);
  const target = resolveElement(query);
  return 'error' in target
    ? target
    : {
        command: { kind: 'mine', symbol: target.value },
        note: target.note,
        resolvedVia: target.via,
      };
}

/** "buy 2 recon mk2 probes": probes are bought like elements but resolve to a tier, not a symbol. */
function resolveProbePurchase(
  kind: 'buy' | 'sell',
  tierId: ProbeTierId | undefined,
  quantity: number
): Resolved {
  if (kind === 'sell') return { error: 'Probes cannot be sold back to the port.' };
  if (!tierId) {
    return {
      error:
        'Which probe? Recon Mk I (mk1), Mk II (mk2), or Mk III (mk3), e.g. "buy 2 recon probes".',
    };
  }
  return { command: { kind: 'buy_probe', tierId, quantity }, note: null };
}

function resolveTrade(kind: 'buy' | 'sell', args: readonly string[]): Resolved {
  const tierMatch = extractProbeTier(args);
  if (tierMatch !== null || args.some((token) => PROBE_WORDS.has(token))) {
    const { quantity } = quantityFromTokens(tierMatch ? tierMatch.rest : args);
    if (quantity < 1 || quantity > MAX_TRADE_QUANTITY) {
      return { error: `Quantity must be between 1 and ${MAX_TRADE_QUANTITY}.` };
    }
    return resolveProbePurchase(kind, tierMatch?.tierId, quantity);
  }
  const { quantity, rest: words } = quantityFromTokens(args);
  if (quantity < 1 || quantity > MAX_TRADE_QUANTITY) {
    return { error: `Quantity must be between 1 and ${MAX_TRADE_QUANTITY}.` };
  }
  const target = resolveElement(targetText(words, true));
  return 'error' in target
    ? target
    : {
        command: { kind, symbol: target.value, quantity },
        note: target.note,
        resolvedVia: target.via,
      };
}

function resolveProbe(args: readonly string[]): Resolved {
  const tierMatch = extractProbeTier(args);
  const tierId = tierMatch?.tierId;
  const remaining = tierMatch ? tierMatch.rest : args;
  const direction = remaining
    .map((token) => lookup(DIRECTION_WORDS, token))
    .find((value): value is ProbeDirection => value !== undefined);
  if (!tierId || !direction) {
    return {
      error:
        'Say which probe and heading, e.g. "probe recon NE". Probes: recon (mk1), mk2, mk3. Headings: N, NE, E, SE, S, SW, W, NW.',
    };
  }
  return { command: { kind: 'probe', tierId, direction }, note: null };
}

/**
 * "scan frontier [system]": chart an unscanned frontier system instead of scanning the
 * current area. With no name the planner picks the frontier; a named one must already be
 * on the chart (the resolver only sees revealed systems).
 */
function resolveScanFrontier(args: readonly string[], state: GameState): Resolved {
  const query = targetText(args.filter((token) => token !== 'frontier'));
  if (query === '') return { command: { kind: 'scan_frontier' }, note: null };
  const target = resolveTarget(query, systemCandidates(state), SYSTEM_LABELS);
  return 'error' in target
    ? target
    : {
        command: { kind: 'scan_frontier', systemId: target.value },
        note: target.note,
        resolvedVia: target.via,
      };
}

/** "wait 3 minutes": a bare number is seconds; a unit token (or `30s`/`3m`) scales it. */
function resolveWait(args: readonly string[]): Resolved {
  const at = args.findIndex((token) => /^\d+[sm]?$/.test(token));
  if (at >= 0) {
    const unit = lookup(WAIT_UNIT_SECONDS, args[at + 1] ?? '') ?? (args[at].endsWith('m') ? 60 : 1);
    const seconds = Number.parseInt(args[at], 10) * unit;
    return seconds > 0
      ? { command: { kind: 'wait', seconds }, note: null }
      : { error: 'How long should I wait? For example: "wait 30 seconds".' };
  }
  // Dictated duration: "wait two hundred seconds" reads as 200 seconds.
  for (let i = 0; i < args.length; i++) {
    const spoken = parseSpokenNumber(args, i);
    if (spoken === undefined) continue;
    const unit = lookup(WAIT_UNIT_SECONDS, args[i + spoken.length] ?? '') ?? 1;
    const seconds = spoken.value * unit;
    return seconds > 0
      ? { command: { kind: 'wait', seconds }, note: null }
      : { error: 'How long should I wait? For example: "wait 30 seconds".' };
  }
  return { command: { kind: 'wait' }, note: null };
}

/** The two verbs whose resolution needs the whole clause or a keyword among its args. */
function resolveProbeOrFrontierScan(
  kind: VerbKind,
  args: readonly string[],
  clauseTokens: readonly string[],
  state: GameState
): Resolved | null {
  // "launch a recon probe east": the tier may come before the verb word `probe`.
  if (kind === 'probe') return resolveProbe(clauseTokens);
  if (kind === 'scan' && args.includes('frontier')) return resolveScanFrontier(args, state);
  return null;
}

export function resolveCommand(
  kind: VerbKind,
  args: readonly string[],
  clauseTokens: readonly string[],
  state: GameState,
  preferBody = false,
  rawTokens: readonly string[] = [],
  verbTokens: readonly string[] = []
): Resolved {
  if (kind === 'select' || kind === 'deselect' || kind === 'info') {
    return resolveSystemCommand(kind, args, state, preferBody);
  }
  if (kind === 'orbit') return resolveOrbit(args, state);
  if (kind === 'mine') return resolveMine(args, state);
  if (kind === 'wait') return resolveWait(args);
  if (kind === 'buy' || kind === 'sell') return resolveTrade(kind, args);
  const special = resolveProbeOrFrontierScan(kind, args, clauseTokens, state);
  if (special !== null) return special;
  if (kind === 'export') {
    const command = args.some((a) => FILE_FLAGS.has(a)) ? 'export_file' : 'export';
    return { command: { kind: command }, note: null };
  }
  if (kind === 'export_file') {
    return args.every((word) => FILE_SAVE_WORDS.has(word))
      ? { command: { kind }, note: null }
      : { error: FILE_SAVE_REFUSAL };
  }
  if (SUBJECTLESS_KINDS.has(kind)) {
    const error = subjectlessTargetError(kind, args, rawTokens, verbTokens, state);
    if (error !== null) return { error };
  }
  return { command: { kind } as CopilotCommand, note: null };
}
