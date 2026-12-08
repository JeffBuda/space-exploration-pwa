import { isTestFile, listFiles, readText } from './shared.mjs';

export const MAX_COMMENT_SHARE = 0.12;
export const MIN_COMMENT_LINES = 4;

const HISTORY = /\b(added|fixed|no longer|used to|previously|formerly|old code|temporary hack)\b/i;
const STARTS_WITH_NEWNESS = /^\W*(now|new)\b/i;
const DEBT_MARKER = /\b(TODO|FIXME|XXX)\b/;
const DIRECTIVE = /eslint-|@ts-|istanbul|v8 ignore/;

function commentText(line, inBlock) {
  const trimmed = line.trim();
  if (inBlock)
    return {
      text: trimmed.replace(/^\*\s?/, '').replace(/\*\/$/, ''),
      inBlock: !trimmed.includes('*/'),
    };
  if (trimmed.startsWith('//')) return { text: trimmed.slice(2).trim(), inBlock: false };
  if (trimmed.startsWith('/*'))
    return {
      text: trimmed.replace(/^\/\*+\s?/, '').replace(/\*\/$/, ''),
      inBlock: !trimmed.includes('*/'),
    };
  return null;
}

export function analyzeComments(source) {
  let commentLines = 0;
  let codeLines = 0;
  let inBlock = false;
  const findings = [];
  source.split('\n').forEach((line, index) => {
    if (line.trim() === '') return;
    const comment = commentText(line, inBlock);
    if (!comment) {
      codeLines += 1;
      return;
    }
    inBlock = comment.inBlock;
    if (DIRECTIVE.test(line)) return;
    commentLines += 1;
    const where = `line ${index + 1}`;
    if (DEBT_MARKER.test(comment.text))
      findings.push(`${where}: debt marker. Open an issue instead.`);
    if (HISTORY.test(comment.text) || STARTS_WITH_NEWNESS.test(comment.text)) {
      findings.push(`${where}: comment tells history. Say why, not what changed.`);
    }
  });
  return { commentLines, codeLines, findings };
}

export function checkSource(source) {
  const { commentLines, codeLines, findings } = analyzeComments(source);
  const share = commentLines / Math.max(commentLines + codeLines, 1);
  if (commentLines >= MIN_COMMENT_LINES && share > MAX_COMMENT_SHARE) {
    findings.push(
      `comment share ${Math.round(share * 100)}% is above ${Math.round(MAX_COMMENT_SHARE * 100)}%`
    );
  }
  return findings;
}

export function runCommentDensity(roots = ['src/playkit', 'src/starbot']) {
  const problems = [];
  for (const root of roots) {
    const files = listFiles(root, (file) => /\.tsx?$/.test(file) && !isTestFile(file));
    for (const file of files)
      for (const finding of checkSource(readText(file))) problems.push(`${file} ${finding}`);
  }
  return problems;
}
