import { createRequire } from 'node:module';

interface PathCondition {
  readonly path?: string | readonly string[];
  readonly pathNot?: string | readonly string[];
  readonly dependencyTypes?: readonly string[];
}
interface DepcruiseRule {
  readonly name: string;
  readonly from: PathCondition;
  readonly to: PathCondition;
}

interface DepcruiseConfig {
  readonly forbidden: readonly DepcruiseRule[];
}

const load = createRequire(import.meta.url);

function isDepcruiseConfig(value: unknown): value is DepcruiseConfig {
  return (
    typeof value === 'object' &&
    value !== null &&
    'forbidden' in value &&
    Array.isArray(value.forbidden)
  );
}

const loaded: unknown = load('../../.dependency-cruiser.cjs');
if (!isDepcruiseConfig(loaded))
  throw new Error('.dependency-cruiser.cjs exports no forbidden rules');
const { forbidden } = loaded;

/** `group` stands in for dependency-cruiser's `$1`: the first capture group of the `from` path. */
function matches(condition: PathCondition, file: string, group = ''): boolean {
  const notList = [condition.pathNot ?? []].flat().map((pattern) => pattern.replace('$1', group));
  const paths = [condition.path ?? []].flat();
  const included = paths.length === 0 || paths.some((pattern) => new RegExp(pattern).test(file));
  return included && !notList.some((pattern) => new RegExp(pattern).test(file));
}

/**
 * True when the named dependency-cruiser rule forbids `from` importing `to`. `dependencyType` is the
 * kind of the edge (`npm`, `core`, `local`, ...) for rules that match on it.
 */
export function violates(rule: string, from: string, to: string, dependencyType?: string): boolean {
  const found = forbidden.find((candidate) => candidate.name === rule);
  if (!found) throw new Error(`no depcruise rule ${rule}`);
  const fromPath = [found.from.path ?? []].flat()[0];
  const group = fromPath === undefined ? '' : (new RegExp(fromPath).exec(from)?.[1] ?? '');
  const typeMatches =
    found.to.dependencyTypes === undefined ||
    (dependencyType !== undefined && found.to.dependencyTypes.includes(dependencyType));
  return matches(found.from, from) && matches(found.to, to, group) && typeMatches;
}
