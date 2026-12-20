import type { FunctionDefNode } from '../../ast/nodes';
import { placedStatements } from './exprs';
import type { Placed, PlacedSite } from './model';
import { defFacts, type DefFacts, type ModuleFacts } from './scope';
import { statementSites } from './sites';

/** One def with its names, its statements, and every place it changes a list or dict in place. */
export interface AnalysedDef {
  readonly definition: FunctionDefNode;
  readonly facts: DefFacts;
  readonly placed: readonly Placed[];
  readonly sites: readonly PlacedSite[];
}

export function analyseDef(definition: FunctionDefNode, module: ModuleFacts): AnalysedDef {
  const facts = defFacts(definition, module);
  const placed = placedStatements(definition.body);
  const sites = placed.flatMap((item): readonly PlacedSite[] =>
    statementSites(item.statement, facts.scope).map((site): PlacedSite => ({ site, placed: item }))
  );
  return { definition, facts, placed, sites };
}
