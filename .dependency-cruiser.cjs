/**
 * dependency-cruiser: zero circular dependencies in src/ and strict one-way
 * layering. Allowed import direction (lower layers never import upper ones):
 *
 *   types -> constants -> engine -> hooks -> components -> app/ -> App.tsx
 *
 * `playkit/` and `starbot/` are the framework-free StarBot layers:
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
/** Type and constants modules of both layouts: `x.types.ts` before the move, `<game>/types.ts` after it. */
const TYPE_MODULES = `^src/${MINIGAME_TREES}/.+(\.|/)(types|constants)\.ts$`;
/** A game's sim, `x.sim.ts` before the move and `<game>/sim.ts` after it. */
const SIM_FILES = `^src/${MINIGAME_TREES}/.+(\.|/)sim\.ts$`;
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

/**
 * PyBot (docs/pybot/SAFETY.md, import rules). src/pybot is the pure core; src/pybot-ide is the IDE built on it.
 * The Phase 8 glue allowlist names mobile-game entry points that may import src/pybot (never src/pybot-ide).
 */
const PYBOT_CORE = '^src/pybot/';
const PYBOT_IDE = '^src/pybot-ide/';
const PYBOT_TERRITORY = '^src/pybot(-ide)?/';
const PYBOT_GLUE_IMPORTERS = [
  '^src/hooks/pybot',
  '^src/lib/pybot',
  '^src/lib/copilotPybot',
  '^src/components/layout/drawer/PyBot',
  '^src/components/map/PyBot',
  '^src/components/game/PyBot',
  '^src/app/pybot',
  '^src/starbot/',
];
const PYBOT_CORE_ALLOWED = [
  '^src/pybot/',
  '^src/engine/((.+\\.types)|mapTypes|constants|commands)\\.ts$',
  '^src/playkit/',
  '^src/lib/(records|noop)\\.ts$',
];
const PYBOT_IDE_ALLOWED = [
  '^src/pybot(-ide)?/',
  '^src/components/(elements|ui)/',
  '^src/game/gameReducer\\.ts$',
  '^src/lib/(persistence|copilot.*|shipCopilotParser|pybotVmLog)\\.ts$',
  '^src/engine/((.+\\.types)|mapTypes|constants)\\.ts$',
];
const PYBOT_IDE_PACKAGES = [
  '^node_modules/react/',
  '^node_modules/react-dom/',
  '^node_modules/@codemirror/',
  '^node_modules/@lezer/',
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
      from: { path: SIM_FILES, pathNot: '\.test\.ts$' },
      to: {
        path: '^src/',
        pathNot: ['^src/engine/constants\.ts$', TYPE_MODULES, KIT],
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
        pathNot: ['^src/engine/constants\.ts$', TYPE_MODULES, KIT],
      },
    },
    {
      name: 'bindings-only-from-registry',
      severity: 'error',
      comment:
        'Only the game list (src/minigames/index.ts) and the composition root import a game def.',
      from: {
        path: '^src/',
        pathNot: [
          '\.test\.tsx?$',
          '^src/stories/',
          '^src/minigames/index\.ts$',
          '^src/game/',
          '^src/minigames/.+/def\.ts$',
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
      name: 'engine-closed-to-minigames',
      severity: 'error',
      comment:
        'G-12: the engine, playkit, starbot, lib and components never import a game; only src/game, tests and stories may. Engine tests may import games to run them.',
      from: { path: '^src/(engine|playkit|starbot|lib|components)/', pathNot: '\.test\.tsx?$' },
      to: { path: '^src/minigames/' },
    },
    {
      name: 'minigame-host-only-lists',
      severity: 'error',
      comment: 'G-12: the generic host imports the two game lists, never a specific game slice.',
      from: { path: '^src/minigames/host/', pathNot: '\.test\.tsx?$' },
      to: {
        path: '^src/minigames/',
        pathNot: [
          '^src/minigames/host/',
          '^src/minigames/(ui\.)?index\.ts$',
          '^src/minigames/kit/',
        ],
      },
    },
    {
      name: 'minigame-slice-no-cross-game',
      severity: 'error',
      comment:
        'G-13: a game slice (types, sim, def, ui) imports only the engine port, the kit and itself, never another game.',
      from: {
        path: '^src/minigames/([^/]+)/',
        pathNot: ['^src/minigames/(kit|host)/', '\.test\.tsx?$'],
      },
      to: {
        path: '^src/minigames/',
        pathNot: ['^src/minigames/$1/', '^src/minigames/(kit|host)/'],
      },
    },
    {
      name: 'minigame-slice-no-react',
      severity: 'error',
      comment:
        'G-13: a slice outside its ui/ folder (types, sim, def, constants) is pure: no React, components, hooks, app or stories.',
      from: {
        path: '^src/minigames/[^/]+/',
        pathNot: ['^src/minigames/host/', '^src/minigames/[^/]+/ui/', '\.test\.tsx?$'],
      },
      to: { path: ['^src/(components|hooks|app|stories)/', 'node_modules/react'] },
    },
    {
      name: 'minigame-slice-not-reducer',
      severity: 'error',
      comment:
        'G-13: a game slice never imports the reducer or the composition root; its only write path is the action a container dispatches.',
      from: { path: '^src/minigames/', pathNot: '\.test\.tsx?$' },
      to: {
        path: ['^src/game/', '^src/engine/gameStateMachine'],
        pathNot: '\.types\.ts$',
      },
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
      name: 'pybot-core-pure',
      severity: 'error',
      comment:
        'src/pybot is the pure core: it imports only its own files, engine types and constants, the command registry, src/playkit and two lib helpers. Never the reducer, the UI, persistence or the IDE.',
      from: { path: '^src/pybot/', pathNot: '\\.test\\.tsx?$' },
      to: { path: '^src/', pathNot: PYBOT_CORE_ALLOWED },
    },
    {
      name: 'pybot-core-no-packages',
      severity: 'error',
      comment: 'src/pybot imports no npm package and no node: builtin.',
      from: { path: '^src/pybot/', pathNot: '\\.test\\.tsx?$' },
      to: { dependencyTypes: NOT_LOCAL_CODE },
    },
    {
      name: 'pybot-ide-allowlist',
      severity: 'error',
      comment:
        'src/pybot-ide may import src/pybot, the shared UI primitives, the reducer and persistence (read only), and engine types and constants. It imports no other app layer.',
      from: { path: '^src/pybot-ide/', pathNot: '\\.test\\.tsx?$' },
      to: { path: '^src/', pathNot: PYBOT_IDE_ALLOWED },
    },
    {
      name: 'pybot-ide-packages',
      severity: 'error',
      comment:
        'src/pybot-ide may import React, react-dom and CodeMirror (@codemirror, @lezer) only.',
      from: { path: '^src/pybot-ide/', pathNot: '\\.test\\.tsx?$' },
      to: { dependencyTypes: NOT_LOCAL_CODE, pathNot: PYBOT_IDE_PACKAGES },
    },
    {
      name: 'pybot-not-imported-outside',
      severity: 'error',
      comment:
        'Nothing outside PyBot territory imports src/pybot, except the Phase 8 glue allowlist, tests and stories.',
      from: {
        path: '^src/',
        pathNot: [
          PYBOT_TERRITORY,
          '\\.test\\.tsx?$',
          '^src/test/',
          '^src/stories/',
          '\\.stories\\.tsx?$',
          ...PYBOT_GLUE_IMPORTERS,
        ],
      },
      to: { path: PYBOT_CORE },
    },
    {
      name: 'pybot-ide-not-imported-outside',
      severity: 'error',
      comment:
        'Nothing outside src/pybot-ide imports src/pybot-ide (keeps CodeMirror and the IDE out of the mobile bundle). Tests and stories may.',
      from: {
        path: '^src/',
        pathNot: [
          PYBOT_IDE,
          '\\.test\\.tsx?$',
          '^src/test/',
          '^src/stories/',
          '\\.stories\\.tsx?$',
        ],
      },
      to: { path: PYBOT_IDE },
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
