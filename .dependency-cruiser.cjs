/**
 * dependency-cruiser: zero circular dependencies in src/ and strict one-way
 * layering. Allowed import direction (lower layers never import upper ones):
 *
 *   types -> constants -> engine -> hooks -> components -> app/ -> App.tsx
 *
 * `lib/` is the shared helper layer: it sits beside the engine (engine imports
 * lib/game, lib re-exports engine types) and below hooks/components/App.
 * Type-only imports are still checked: a type cycle is still a cycle.
 */

const UPPER = '^src/(hooks|components|app|stories|App\.tsx|main\.tsx)';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Circular dependencies are forbidden in src/.',
      from: {},
      to: { circular: true },
    },
    {
      name: 'types-are-leaves',
      severity: 'error',
      comment: 'Type modules (*.types.ts, mapTypes.ts) may only depend on other type modules.',
      from: { path: '^src/engine/(.+\.types|mapTypes)\.ts$' },
      to: { path: '^src/', pathNot: '^src/engine/(.+\.types|mapTypes)\.ts$' },
    },
    {
      name: 'constants-below-engine',
      severity: 'error',
      comment: 'constants may only depend on type modules.',
      from: { path: '^src/engine/constants\.ts$' },
      to: { path: '^src/', pathNot: '^src/engine/(.+\.types|mapTypes)\.ts$' },
    },
    {
      name: 'engine-not-upward',
      severity: 'error',
      comment: 'engine/ is pure: it must not import hooks, components or App.',
      from: { path: '^src/engine/', pathNot: '\.test\.tsx?$' },
      to: { path: UPPER },
    },
    {
      name: 'lib-not-upward',
      severity: 'error',
      comment: 'lib/ must not import hooks, components or App.',
      from: { path: '^src/lib/', pathNot: '\.test\.tsx?$' },
      to: { path: UPPER },
    },
    {
      name: 'hooks-not-upward',
      severity: 'error',
      comment: 'hooks/ must not import components or App.',
      from: { path: '^src/hooks/', pathNot: '\.test\.tsx?$' },
      to: { path: '^src/(components|app|stories|App\.tsx|main\.tsx)' },
    },
    {
      name: 'components-not-upward',
      severity: 'error',
      comment: 'components/ must not import app/, App or the entry point.',
      from: { path: '^src/components/', pathNot: '\.test\.tsx?$' },
      to: { path: '^src/(app|App\.tsx|main\.tsx)' },
    },
    {
      name: 'production-not-importing-tests',
      severity: 'error',
      comment: 'Production code must not import test files or Vitest-only helpers.',
      from: { path: '^src/', pathNot: ['\.test\.tsx?$', '^src/test/', '^src/stories/'] },
      to: { path: ['\.test\.tsx?$', '^src/test/'] },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'],
    },
    exclude: { path: '^src/vite-env\.d\.ts$' },
  },
};
