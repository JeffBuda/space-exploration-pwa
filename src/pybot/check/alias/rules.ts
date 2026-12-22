import { diagnostic, type Diagnostic } from '../diagnostic';
import type { AnalysedDef } from './analysis';
import { ownExpressions, subexpressions, textOf } from './exprs';
import { exprKind, isImmutableKind } from './kinds';
import { conflicts, liveRefs } from './live';
import { statementKept } from './kept';
import type { Binding, PlacedSite } from './model';
import { holdsReferenceAcross } from './order';
import { isOwned } from './owned';

export const MEMORY = 'memory';

export interface Context {
  readonly def: AnalysedDef;
}

type SiteRule = (item: PlacedSite, context: Context) => readonly Diagnostic[] | undefined;

/** A change to a value that is not behind a name. A new temporary cannot be shared, so only the VM's own fault applies to it. */
function unnamedRule(item: PlacedSite, context: Context): readonly Diagnostic[] | undefined {
  const { site } = item;
  const isShared = site.root === undefined && !isOwned(site.receiver, context.def.facts.scope);
  return isShared ? [diagnostic('alias.unnamed', site.span)] : undefined;
}

/** A change below the root's own list or dict, except one level below `memory`, which the game owns (LANGUAGE.md section 3). */
function nestedRule(item: PlacedSite): readonly Diagnostic[] | undefined {
  const { site } = item;
  const deepest = site.root === MEMORY ? 1 : 0;
  if (site.root === undefined || site.level <= deepest) {
    return undefined;
  }
  return [diagnostic('alias.nested', site.span, site.root, textOf(site.receiver))];
}

function isOwnedBinding(binding: Binding, context: Context): boolean {
  const scope = context.def.facts.scope;
  if (binding.fixedKind !== undefined) {
    return isImmutableKind(binding.fixedKind);
  }
  if (binding.value === undefined || !isOwned(binding.value, scope)) {
    return false;
  }
  return !binding.grouped || isImmutableKind(exprKind(binding.value, scope));
}

function describeBinding(binding: Binding): string {
  const line = binding.span.line;
  if (binding.source === 'loop' && binding.value !== undefined) {
    return `an item of ${textOf(binding.value)} (the for loop on line ${line})`;
  }
  if (binding.grouped) {
    return `the other name set in the same assignment (line ${line})`;
  }
  return binding.value === undefined
    ? `a value unpacked on line ${line}`
    : `${textOf(binding.value)} (line ${line})`;
}

type BindingCode = 'alias.module_level' | 'alias.parameter' | 'alias.shared';

const AUGMENT_REASONS: Readonly<Record<BindingCode, (extra: string) => string>> = Object.freeze({
  'alias.module_level': () => 'is defined outside this def, so other code may read the same list',
  'alias.parameter': () => "is a parameter, so the caller's list could change too",
  'alias.shared': (extra) => `could be the same list or dict as ${extra}`,
});

/** `x += y` on a name has a fix that is always legal: `x = x + y` builds a new value instead of changing x in place. */
function bindingDiagnostic(
  item: PlacedSite,
  root: string,
  code: BindingCode,
  extra: string
): readonly Diagnostic[] {
  const { form, receiver, span } = item.site;
  return form === 'augment' && receiver.kind === 'Name'
    ? [diagnostic('alias.augment', span, root, AUGMENT_REASONS[code](extra))]
    : [diagnostic(code, span, root, extra)];
}

/** The name must be a local that only ever holds a new list or dict, never a parameter, an item or another name's value. */
function bindingRule(item: PlacedSite, context: Context): readonly Diagnostic[] | undefined {
  const { root } = item.site;
  const { scope, bindings, params } = context.def.facts;
  if (root === undefined || root === MEMORY) {
    return undefined;
  }
  if (scope.context.locals?.has(root) !== true) {
    return bindingDiagnostic(item, root, 'alias.module_level', '');
  }
  if (params.includes(root)) {
    return bindingDiagnostic(item, root, 'alias.parameter', '');
  }
  const shared = bindings.find(
    (binding) => binding.name === root && !isOwnedBinding(binding, context)
  );
  return shared === undefined
    ? undefined
    : bindingDiagnostic(item, root, 'alias.shared', describeBinding(shared));
}

function loopRule(item: PlacedSite, context: Context): readonly Diagnostic[] | undefined {
  const { site, placed } = item;
  const scope = context.def.facts.scope;
  const loop = placed.loops.find((candidate) =>
    liveRefs(candidate.iter, scope).some((ref) => conflicts(site, ref))
  );
  if (loop !== undefined && site.root !== undefined) {
    return [diagnostic('alias.loop', site.span, site.root, String(loop.span.line))];
  }
  const call = site.call;
  const compLoop =
    call === undefined
      ? undefined
      : ownExpressions(placed.statement)
          .flatMap(subexpressions)
          .find(
            (expr) =>
              expr.kind === 'ListComp' &&
              subexpressions(expr).includes(call) &&
              expr.generators.some((clause) =>
                liveRefs(clause.iter, scope).some((ref) => conflicts(site, ref))
              )
          );
  return compLoop === undefined || site.root === undefined
    ? undefined
    : [diagnostic('alias.loop', site.span, site.root, String(compLoop.span.line))];
}

/**
 * A change inside a statement that an earlier part of the statement still holds the object for could be evaluated in a
 * different order by Python (`xs + [xs.pop()]`). Changes on a line of their own, or after the reading is done, are fine.
 */
function orderRule(item: PlacedSite): readonly Diagnostic[] | undefined {
  const { site, placed } = item;
  if (site.call === undefined || site.root === undefined) {
    return undefined;
  }
  return holdsReferenceAcross(placed.statement, site.call, site.root)
    ? [diagnostic('alias.order', site.span, site.root)]
    : undefined;
}

const SITE_RULES: readonly SiteRule[] = Object.freeze<readonly SiteRule[]>([
  unnamedRule,
  nestedRule,
  bindingRule,
  loopRule,
  orderRule,
]);

/** The first rule a change breaks, so one root cause gives one message. */
export function siteDiagnostics(item: PlacedSite, context: Context): readonly Diagnostic[] {
  return (
    SITE_RULES.reduce<readonly Diagnostic[] | undefined>(
      (found, rule) => found ?? rule(item, context),
      undefined
    ) ?? []
  );
}

function mutatedRoots(def: AnalysedDef, flagged: readonly string[]): readonly string[] {
  const roots = def.sites
    .filter((item) => item.site.level === 0 && item.site.root !== MEMORY)
    .flatMap((item): readonly string[] => (item.site.root === undefined ? [] : [item.site.root]));
  return [...new Set(roots)].filter((root) => !flagged.includes(root));
}

/** A name changed in place must not be kept a second time anywhere in its def (LANGUAGE.md section 3). */
export function escapeDiagnostics(
  def: AnalysedDef,
  flagged: readonly string[]
): readonly Diagnostic[] {
  const roots = mutatedRoots(def, flagged);
  const firstLine = (root: string): string =>
    String(
      def.sites.find((item) => item.site.root === root && item.site.level === 0)?.site.span.line ??
        0
    );
  return def.placed
    .flatMap((item) => statementKept(item.statement, def.facts.scope))
    .filter((use) => use.bare && roots.includes(use.root))
    .map((use) => diagnostic('alias.escapes', use.span, use.root, firstLine(use.root)));
}

export function defContext(def: AnalysedDef): Context {
  return { def };
}
