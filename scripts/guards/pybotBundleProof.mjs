import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

// The mobile bundle may not mention PyBot before Phase 8 (docs/pybot/SAFETY.md, Bundle proof).
// The IDE is built into dist/pybot-ide/, which is served separately and excluded here.
// When gate G1 is approved (docs/pybot/GATES.md), the deploy coupling (PB-098/PB-128) allows
// the PyBot IDE and docs subpaths to appear in the service-worker denylist.
// When gate G2 is approved (Phase 8), src/pybot/ runtime symbols are allowed in the mobile bundle,
// while PyBotIDE and CodeMirror remain strictly forbidden from entering mobile bundle assets.
const IDE_DIRECTORY = 'pybot-ide';
const DOCS_DIRECTORY = 'pybot-docs';
const TEXT_EXTENSIONS = ['.js', '.css', '.html', '.json', '.webmanifest', '.svg', '.txt'];
const MENTIONS_PYBOT = /pybot/i;
const BUNDLED_IDE_OR_EDITOR = /@codemirror|@lezer\/python|cm-editor|PyBotIDE/;

const isMobileAsset = (path) =>
  !path.startsWith(`${IDE_DIRECTORY}/`) &&
  !path.startsWith(`${DOCS_DIRECTORY}/`) &&
  path.startsWith('assets/');

export function pybotBundleProblems(files, { gatesApproved = false, g2Approved = false } = {}) {
  if (g2Approved) {
    return files
      .filter(({ path, text }) => isMobileAsset(path) && BUNDLED_IDE_OR_EDITOR.test(text))
      .map(
        ({ path }) =>
          `${path} bundles PyBotIDE/CodeMirror; the mobile bundle must not include the IDE editor`
      );
  }
  if (gatesApproved) return [];
  return files
    .filter(({ path, text }) => !path.startsWith(`${IDE_DIRECTORY}/`) && MENTIONS_PYBOT.test(text))
    .map(({ path }) => `${path} mentions PyBot; the mobile bundle may not until Phase 8`);
}

function filesUnder(dir, root) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return filesUnder(full, root);
    if (!TEXT_EXTENSIONS.some((extension) => name.endsWith(extension))) return [];
    return [{ path: relative(root, full).split(sep).join('/'), text: readFileSync(full, 'utf8') }];
  });
}

/** Every text file under `dist`, with its path relative to it. */
export function readDistTexts(dist) {
  return filesUnder(dist, dist);
}
