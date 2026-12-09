/**
 * dependency-cruiser: zero circular dependencies in src/ and strict one-way
 * layering. Allowed import direction (lower layers never import upper ones):
 *
 *   types -> constants -> engine -> hooks -> components -> app/ -> App.tsx
 *
 * `playkit/` and `starbot/` are the framework-free StarBot layers (docs/starbot/ARCHITECTURE.md):
 *   engine types and constants -> playkit -> starbot -> hooks -> components
 * They never import the reducer, persistence or an npm package.
 *
 * `lib/` is the shared helper layer: it sits beside the engine (engine imports
 * lib/game, lib re-exports engine types) and below hooks/components/App.
 * Type-only imports are still checked: a type cycle is still a cycle.
 */

const UPPER = '^src/(hooks|components|app|stories|playkit|starbot|App\.tsx|main\.tsx)';
const ABOVE_STARBOT = '^src/(hooks|components|app|stories|App\.tsx|main\.tsx)';
const ENGINE_TYPES_AND_CONSTANTS = '^src/engine/((.+\.types)|mapTypes|constants)\.ts$';
const MINIGAME_TREES = '(engine/minigames|minigames)';
const KIT = `^src/${MINIGAME_TREES}/kit/`;
const PERSISTENCE = '^src/lib/(persistence|logStorage)';
const NOT_LOCAL_CODE = [
  'npm',
  'npm-dev',
  'npm-optional',
  'npm-peer',
  'npm-bundled',
  'npm-no-pkg',
  'npm-unknown',
  'core',
];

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
      name: 'minigame-sim-closed',
      severity: 'error',
      comment:
        'A minigame sim is a closed pure machine: it may import only the shared constants, type modules and the kit, so replay cannot depend on anything that varies by device or run. The path covers nested game folders and both trees (before and after the move to src/minigames).',
      from: { path: `^src/${MINIGAME_TREES}/.+\.sim\.ts$`, pathNot: '\.test\.ts$' },
      to: {
        path: '^src/',
        pathNot: [
          '^src/engine/constants\.ts$',
          `^src/${MINIGAME_TREES}/.+\.(types|constants)\.ts$`,
          KIT,
        ],
      },
    },
    {
      name: 'minigame-kit-closed',
      severity: 'error',
      comment:
        'The minigame kit is pure integer math: it imports only constants, type modules and itself.',
      from: { path: KIT, pathNot: '\.test\.ts$' },
      to: {
        path: '^src/',
        pathNot: ['^src/engine/constants\.ts$', `^src/${MINIGAME_TREES}/.+\.types\.ts$`, KIT],
      },
    },
    {
      name: 'bindings-only-from-registry',
      severity: 'error',
      comment:
        'Only the game list (src/minigames/index.ts) and the composition root import a game def. The listed files are known leaks that PRs D1 and D2 remove; do not add to the list.',
      from: {
        path: '^src/',
        pathNot: [
          '\.test\.tsx?$',
          '^src/stories/',
          '^src/minigames/index\.ts$',
          '^src/game/',
          '^src/minigames/.+/def\.ts$',
          '^src/engine/gameStateMachine\.lander\.ts$',
          '^src/minigames/.+/ui/(LanderContainer|PirateEncounterContainer)\.tsx$',
        ],
      },
      to: { path: '^src/minigames/.+/def\.ts$' },
    },
    {
      name: 'registry-only-from-game',
      severity: 'error',
      comment:
        'Only the composition root (src/game) imports the game list (src/minigames/index.ts); the engine receives it through EngineEnv.',
      from: {
        path: '^src/',
        pathNot: ['\.test\.tsx?$', '^src/stories/', '^src/test/', '^src/game/'],
      },
      to: { path: '^src/minigames/index\.ts$' },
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
      name: 'game-not-upward',
      severity: 'error',
      comment:
        'src/game is the composition root: it may import the engine and the games, never hooks, components or app.',
      from: { path: '^src/game/', pathNot: '\.test\.tsx?$' },
      to: { path: UPPER },
    },
    {
      name: 'engine-not-game',
      severity: 'error',
      comment:
        'The engine receives its games from the composition root; it never imports src/game.',
      from: { path: '^src/engine/', pathNot: '\.test\.tsx?$' },
      to: { path: '^src/game/' },
    },
    {
      name: 'engine-not-minigames',
      severity: 'error',
      comment:
        'The engine is game-blind: it never imports src/minigames (its tests may, to run real games).',
      from: { path: '^src/engine/', pathNot: '\.test\.tsx?$' },
      to: { path: '^src/minigames/' },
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
      name: 'playkit-framework-free',
      severity: 'error',
      comment:
        'playkit/ reads engine state only: no hooks, components, app, starbot or persistence.',
      from: { path: '^src/playkit/', pathNot: '\.test\.tsx?$' },
      to: { path: [ABOVE_STARBOT, '^src/starbot/', PERSISTENCE] },
    },
    {
      name: 'playkit-no-packages',
      severity: 'error',
      comment: 'playkit/ imports no npm package: it must stay pure and portable.',
      from: { path: '^src/playkit/', pathNot: '\.test\.tsx?$' },
      to: { dependencyTypes: NOT_LOCAL_CODE },
    },
    {
      name: 'starbot-no-engine-write-path',
      severity: 'error',
      comment:
        'starbot/ may import engine types and constants only, so it can never reach the reducer. It also has no hooks, components or persistence.',
      from: { path: '^src/starbot/', pathNot: '\.test\.tsx?$' },
      to: {
        path: ['^src/engine/', ABOVE_STARBOT, PERSISTENCE],
        pathNot: ENGINE_TYPES_AND_CONSTANTS,
      },
    },
    {
      name: 'starbot-no-packages',
      severity: 'error',
      comment: 'starbot/ imports no npm package: it must stay pure and portable.',
      from: { path: '^src/starbot/', pathNot: '\.test\.tsx?$' },
      to: { dependencyTypes: NOT_LOCAL_CODE },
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
