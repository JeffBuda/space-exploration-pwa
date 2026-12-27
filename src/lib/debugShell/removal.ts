/** Taking pieces away: which ones a line or a result names, what to ask before it, and the actions that remove them. */
import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import { lookup } from '../records';
import { recordIn } from './findRows';
import { sourceOf } from './sources';
import type { DebugRow, DebugView, NounId, Parsed, RemovalKind, RemovalTarget } from './types';

export interface RemovalPlan {
  readonly targets: readonly RemovalTarget[];
  readonly names: readonly string[];
}

const NOUN_OF_KIND: Readonly<Record<RemovalKind, NounId>> = {
  colony: 'colonies',
  freighter: 'freighters',
  probe: 'probes',
  pirate: 'pirates',
};

const KIND_OF_NOUN: Readonly<Record<string, RemovalKind>> = {
  colonies: 'colony',
  freighters: 'freighter',
  probes: 'probe',
  pirates: 'pirate',
};

const KIND_OF_NAME: Readonly<Record<string, RemovalKind>> = {
  colony: 'colony',
  freighter: 'freighter',
  probe: 'probe',
  'pirated lane': 'pirate',
};

const PLURALS: Readonly<Record<RemovalKind, readonly [string, string]>> = {
  colony: ['colony', 'colonies'],
  freighter: ['freighter', 'freighters'],
  probe: ['probe', 'probes'],
  pirate: ['pirated lane', 'pirated lanes'],
};

const REMOVABLE = 'colonies, freighters, probes and pirated lanes';
const SHOWN_NAMES = 5;

function kindOf(noun: NounId | undefined, row: DebugRow): RemovalKind | null {
  if (noun === 'lanes') return row.fields.pirates === 'yes' ? 'pirate' : null;
  if (noun === 'fleet') return lookup(KIND_OF_NAME, String(row.fields.kind)) ?? null;
  if (noun !== undefined) return lookup(KIND_OF_NOUN, noun) ?? null;
  return lookup(KIND_OF_NAME, String(row.fields.type)) ?? null;
}

const planOf = (rows: readonly DebugRow[], kinds: readonly RemovalKind[]): RemovalPlan => ({
  targets: rows.map((row, index) => ({ kind: kinds[index], id: row.id })),
  names: rows.map((row) => row.name),
});

/** Every row of the open result, when it is a kind that can be removed. */
export function removalFromView(view: DebugView): Parsed<RemovalPlan> {
  const kinds = view.rows.map((row) => kindOf(view.noun, row));
  const rows = view.rows.filter((_, index) => kinds[index] !== null);
  if (view.rows.length > 0 && rows.length === 0) {
    return {
      ok: false,
      error: `“rm” works on ${REMOVABLE}. This result is ${view.label.many}${view.noun === 'lanes' ? ', and none of them has pirates' : ''}.`,
    };
  }
  if (rows.length === 0) return { ok: false, error: 'There is nothing in the result to remove.' };
  return {
    ok: true,
    value: planOf(
      rows,
      kinds.filter((kind) => kind !== null)
    ),
  };
}

function rowFor(target: RemovalTarget, state: GameState): DebugRow | undefined {
  return sourceOf(NOUN_OF_KIND[target.kind])
    .rows(state)
    .find((row) => row.id === target.id);
}

/** The named pieces, minus any that are already gone. */
export function removalFromTargets(
  targets: readonly RemovalTarget[],
  state: GameState
): Parsed<RemovalPlan> {
  const found = targets.flatMap((target) => {
    const row = rowFor(target, state);
    return row === undefined ? [] : [{ target, row }];
  });
  if (found.length === 0)
    return { ok: false, error: 'Nothing to remove: those pieces are already gone.' };
  return {
    ok: true,
    value: { targets: found.map((each) => each.target), names: found.map((each) => each.row.name) },
  };
}

const REMOVABLE_NOUNS: readonly NounId[] = ['colonies', 'freighters', 'probes', 'pirates'];

/** One piece named by id, name or number, in the kind of piece said or in the first kind that has it. */
export function removalFromRef(
  noun: NounId | null,
  ref: string,
  state: GameState
): Parsed<RemovalPlan> {
  const asked = noun === 'lanes' ? 'pirates' : noun;
  const nouns = asked === null ? REMOVABLE_NOUNS : [asked];
  for (const each of nouns) {
    const kind = lookup(KIND_OF_NOUN, each);
    if (kind === undefined)
      return { ok: false, error: `“rm” works on ${REMOVABLE}, not ${sourceOf(each).plural}.` };
    const found = recordIn(sourceOf(each), ref, state, false);
    if (!found.ok) return found;
    if (found.value !== null) return { ok: true, value: planOf([found.value], [kind]) };
  }
  return {
    ok: false,
    error: `No ${asked === null ? 'colony, freighter, probe or pirated lane' : sourceOf(asked).singular} matches “${ref}”. List them first, for example "debug ls colonies".`,
  };
}

function countsText(targets: readonly RemovalTarget[]): string {
  const kinds = [...new Set(targets.map((target) => target.kind))];
  return kinds
    .map((kind) => {
      const count = targets.filter((target) => target.kind === kind).length;
      return `${String(count)} ${PLURALS[kind][count === 1 ? 0 : 1]}`;
    })
    .join(' and ');
}

function namesText(names: readonly string[]): string {
  const shown = names.slice(0, SHOWN_NAMES).join(', ');
  const more = names.length - SHOWN_NAMES;
  return more > 0 ? `${shown} and ${String(more)} more` : shown;
}

/** What the player is asked to agree to. */
export const removalSummary = (plan: RemovalPlan): string =>
  `Remove ${countsText(plan.targets)} (${namesText(plan.names)})`;

/** What is said once they are gone. */
export const removalDone = (plan: RemovalPlan): string =>
  `Removed ${countsText(plan.targets)} (${namesText(plan.names)}). This run is marked as using debug commands.`;

/** The exact line that removes these pieces, so agreeing needs no open result. */
export const removalLine = (plan: RemovalPlan): string =>
  `debug rm ${plan.targets.map((target) => `${target.kind}:${target.id}`).join(' ')}`;

function actionFor(target: RemovalTarget): GameAction {
  if (target.kind === 'colony') return { type: 'REMOVE_COLONY', payload: { bodyId: target.id } };
  if (target.kind === 'pirate')
    return { type: 'DEBUG_REMOVE', payload: { kind: 'pirate', edgeId: target.id } };
  return { type: 'DEBUG_REMOVE', payload: { kind: target.kind, id: target.id } };
}

export const removalActions = (plan: RemovalPlan): readonly GameAction[] =>
  plan.targets.map(actionFor);
