// Regenerates the committed PyBot parser from pybot.peggy, or with --check fails when it is stale (PB-121).
// Run through `npm run pybot:sync` and `npm run pybot:sync -- --check`.
import peggy from 'peggy';
import prettier from 'prettier';
import {
  readCommittedFiles,
  readGrammar,
  renderParserFiles,
  staleFiles,
  writeGeneratedFiles,
} from './parserFiles.mjs';

const rendered = await renderParserFiles(readGrammar(), { peggy, prettier });
const stale = staleFiles(rendered, readCommittedFiles());

if (process.argv.includes('--check')) {
  if (stale.length === 0) {
    console.log('pybot:sync: the committed parser matches pybot.peggy.');
  } else {
    for (const relativePath of stale) {
      console.error(`pybot:sync: stale ${relativePath}`);
    }
    console.error('pybot:sync: run `npm run pybot:sync` and commit the regenerated files.');
    process.exitCode = 1;
  }
} else {
  writeGeneratedFiles(rendered);
  console.log(
    stale.length === 0
      ? 'pybot:sync: the committed parser was already up to date.'
      : `pybot:sync: regenerated ${stale.join(', ')}`
  );
}
