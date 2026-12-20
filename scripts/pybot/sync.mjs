// Regenerates the committed PyBot parser (from pybot.peggy) and the committed helper library (from helpers.py), or with
// --check fails when either is stale (PB-121). Run through `npm run pybot:sync` and `npm run pybot:sync -- --check`.
import peggy from 'peggy';
import prettier from 'prettier';
import {
  readCommittedFiles,
  readGrammar,
  renderParserFiles,
  staleFiles,
  writeGeneratedFiles,
} from './parserFiles.mjs';
import {
  readCommittedPreludeFiles,
  readPreludeSource,
  renderPreludeFiles,
} from './preludeFiles.mjs';

const rendered = new Map([
  ...(await renderParserFiles(readGrammar(), { peggy, prettier })),
  ...(await renderPreludeFiles(readPreludeSource(), { prettier })),
]);
const committed = new Map([...readCommittedFiles(), ...readCommittedPreludeFiles()]);
const stale = staleFiles(rendered, committed);

if (process.argv.includes('--check')) {
  if (stale.length === 0) {
    console.log('pybot:sync: the committed parser and helper library match their sources.');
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
      ? 'pybot:sync: the committed files were already up to date.'
      : `pybot:sync: regenerated ${stale.join(', ')}`
  );
}
