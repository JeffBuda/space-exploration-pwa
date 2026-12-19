import peggy from 'peggy';
import prettier from 'prettier';
import { describe, expect, it } from 'vitest';
import {
  DECLARATION_PATH,
  PARSER_PATH,
  readCommittedFiles,
  readGrammar,
  renderParserFiles,
  staleFiles,
} from './parserFiles.mjs';

const render = (grammarText) => renderParserFiles(grammarText, { peggy, prettier });

describe('pybot:sync: the committed parser is regenerated from pybot.peggy (PB-041)', () => {
  it('renders byte-identical files when the same grammar is rendered twice', async () => {
    const grammar = readGrammar();
    const first = await render(grammar);
    const second = await render(grammar);
    expect([...second]).toEqual([...first]);
  });

  it('commits the parser and declaration that the grammar generates, byte for byte (PB-121)', async () => {
    const rendered = await render(readGrammar());
    expect(staleFiles(rendered, readCommittedFiles())).toEqual([]);
  });

  it('names the parser as stale when its committed text differs from the render', async () => {
    const rendered = await render(readGrammar());
    const committed = readCommittedFiles();
    committed.set(PARSER_PATH, `${committed.get(PARSER_PATH)}\n// edited\n`);
    expect(staleFiles(rendered, committed)).toEqual([PARSER_PATH]);
  });

  it('names a committed file that is missing as stale', async () => {
    const rendered = await render(readGrammar());
    const committed = readCommittedFiles();
    committed.delete(DECLARATION_PATH);
    expect(staleFiles(rendered, committed)).toEqual([DECLARATION_PATH]);
  });

  it('treats an edited grammar rule as stale, so a grammar change needs a regenerated parser', async () => {
    const edited = await render(readGrammar().replace('"identifier"', '"identifier probe"'));
    expect(staleFiles(edited, readCommittedFiles())).toEqual([PARSER_PATH]);
  });

  it('declares parse(input, options) returning a ModuleNode', () => {
    expect(readCommittedFiles().get(DECLARATION_PATH)).toContain(
      'export declare function parse(input: string, options: GrammarOptions): ModuleNode;'
    );
  });
});
