import type { CallNode, Expression, ForNode, Span, Statement } from '../../ast/nodes';
import type { Context } from '../context';

/**
 * What an expression can hold. `numeric`, `text` and `immutable` values cannot be changed in place, so sharing them
 * is harmless; `other` is anything else. `bottom` only starts the fixpoint that infers the kind of each name.
 */
export type Kind = 'bottom' | 'numeric' | 'text' | 'immutable' | 'other';
export type KindEnv = Readonly<Record<string, Kind>>;

/** What the aliasing rule knows about one def: its names, the modules its from-imports name, and the kind of each name. */
export interface DefScope {
  readonly context: Context;
  readonly imported: Readonly<Record<string, string>>;
  readonly kinds: KindEnv;
}

/** A statement with the for loops whose bodies contain it. */
export interface Placed {
  readonly statement: Statement;
  readonly loops: readonly ForNode[];
}

export type BindingSource = 'param' | 'loop' | 'assign' | 'unpack';

/** One place that gives a name a value. `fixedKind` is set when the value is not an expression of the script. */
export interface Binding {
  readonly name: string;
  readonly source: BindingSource;
  readonly value: Expression | undefined;
  readonly fixedKind: Kind | undefined;
  readonly grouped: boolean;
  readonly span: Span;
}

/** A use of a name, or of a `memory` key when `root` is `memory` (`key` is the first index). */
export interface Ref {
  readonly root: string;
  readonly key: Expression | undefined;
  readonly span: Span;
}

/** A use that may keep a second reference. `bare` is the plain name, not an index or a getter. */
export interface Kept extends Ref {
  readonly bare: boolean;
}

export type SiteForm = 'call' | 'store' | 'augment';

/**
 * A place where Python would change a list or dict in place. `level` counts the items below the root whose object
 * changes: 0 is the root's own list or dict, 1 is an item of it.
 */
export interface Site {
  readonly root: string | undefined;
  readonly level: number;
  readonly key: Expression | undefined;
  readonly span: Span;
  readonly receiver: Expression;
  readonly form: SiteForm;
  readonly attr: string | undefined;
  readonly stored: Expression | undefined;
  readonly call: CallNode | undefined;
}

export interface PlacedSite {
  readonly site: Site;
  readonly placed: Placed;
}
