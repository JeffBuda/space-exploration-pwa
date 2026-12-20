import type { ModuleNode } from '../../ast/nodes';
import type { Diagnostic } from '../diagnostic';
import { analyseDef, type AnalysedDef } from './analysis';
import { hotKeys, memoryDiagnostics, type HotKeys } from './memory';
import type { PlacedSite } from './model';
import { defContext, escapeDiagnostics, siteDiagnostics } from './rules';
import { moduleFacts } from './scope';

interface SiteFindings {
  readonly item: PlacedSite;
  readonly found: readonly Diagnostic[];
}

function defDiagnostics(def: AnalysedDef, hot: HotKeys): readonly Diagnostic[] {
  const context = defContext(def);
  const perSite = def.sites.map((item): SiteFindings => ({
    item,
    found: siteDiagnostics(item, context),
  }));
  const flagged = perSite.flatMap(({ item, found }): readonly string[] =>
    found.length > 0 && item.site.root !== undefined ? [item.site.root] : []
  );
  return [
    ...perSite.flatMap(({ found }) => found),
    ...escapeDiagnostics(def, flagged),
    ...memoryDiagnostics(def, hot),
  ];
}

/**
 * LANGUAGE.md section 3 (PB-125, PB-126): PyBot copies a list or dict on every change, so the Check refuses any
 * program in which Python would change one in place while something else could still see it.
 */
export function aliasDiagnostics(module: ModuleNode): readonly Diagnostic[] {
  const facts = moduleFacts(module);
  const defs = module.body.flatMap((statement): readonly AnalysedDef[] =>
    statement.kind === 'FunctionDef' ? [analyseDef(statement, facts)] : []
  );
  const hot = hotKeys(defs);
  return defs.flatMap((def) => defDiagnostics(def, hot));
}
