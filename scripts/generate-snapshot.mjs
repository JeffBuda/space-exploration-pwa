/**
 * scripts/generate-snapshot.mjs
 *
 * Zero-dependency codebase snapshot generator for the Space Exploration PWA.
 *
 * Scans `src/` (excluding `*.test.*` and `*.stories.*`) and writes
 * `docs/CODEBASE_SNAPSHOT.md` containing:
 *   1. The active source file list under `src/`.
 *   2. Exported `type`, `interface`, `enum`, `const`, and `function` signatures
 *      from `src/engine/`, `src/types/` (if present), and
 *      `src/lib/featureFlags.ts`, without dumping full function bodies or huge
 *      static lookup arrays.
 *
 * The output is git-ignored: it is a local reading aid and is never committed.
 *
 * Usage: node scripts/generate-snapshot.mjs
 */

import fs from 'fs';
import path from 'path';

let scriptPath = new URL(import.meta.url).pathname;
// On Windows, `url.pathname` is "/C:/Users/..." — drop the leading slash so
// path resolution treats "C:" as a drive root rather than re-rooting to "/".
if (/^\/[a-zA-Z]:/.test(scriptPath)) scriptPath = scriptPath.slice(1);
const SCRIPT_DIR = path.dirname(scriptPath);
const ROOT = path.resolve(SCRIPT_DIR, '..');
const SRC = path.join(ROOT, 'src');
const OUT_DIR = path.join(ROOT, 'docs');
const OUT_FILE = path.join(OUT_DIR, 'CODEBASE_SNAPSHOT.md');

const EXCLUDE_RE = /\.(test|stories)\.(ts|tsx)$/;
const MAX_SIGNATURE_LEN = 200;

const SIGNATURE_DIRS = ['src/engine', 'src/types']; // relative to repo root
const SIGNATURE_FILES = ['lib/featureFlags.ts']; // relative to src/

/** Recursively collect .ts/.tsx files under `dir`, relative to `src/`. */
function collectSourceFiles(dir, relative = '') {
  let files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = relative ? `${relative}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      files = files.concat(collectSourceFiles(full, rel));
    } else if (
      entry.isFile() &&
      (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) &&
      !EXCLUDE_RE.test(entry.name)
    ) {
      files.push(rel);
    }
  }
  return files.sort((a, b) => a.localeCompare(b));
}

/** Remove line and block comments so they cannot trigger false matches. */
function stripComments(code) {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
}

function skipWhitespace(s, i) {
  while (i < s.length && /\s/.test(s[i])) i++;
  return i;
}

function readIdentifier(s, i) {
  const match = /^[A-Za-z_$][\w$]*/.exec(s.slice(i));
  return match ? match[0] : '';
}

/**
 * Scan from index `i` (depth 0) to the first occurrence of `stopChar` at
 * depth 0, respecting strings and balanced (), [], {}.
 */
function scanTo(s, i, stopChar) {
  let str = null;
  let depth = 0;
  for (; i < s.length; i++) {
    const ch = s[i];
    if (str) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === str) str = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      str = ch;
      continue;
    }
    // A stop char at depth 0 ends the segment — even when it is an opener
    // (e.g. scanning for the function body's `{`).
    if (depth === 0 && ch === stopChar) return i;
    if (ch === '(' || ch === '[' || ch === '{') {
      depth++;
      continue;
    }
    if (ch === ')' || ch === ']' || ch === '}') {
      if (depth > 0) depth--;
      continue;
    }
  }
  return s.length;
}

/** Collapse whitespace and truncate long signatures so the snapshot stays compact. */
function compactSignature(sig) {
  let oneLine = sig.replace(/\s+/g, ' ').trim();
  if (oneLine.length > MAX_SIGNATURE_LEN) {
    oneLine = oneLine.slice(0, MAX_SIGNATURE_LEN).trimEnd() + ' …';
  }
  return oneLine;
}

/** Extract top-level export declarations from a file's text. */
function extractDeclarations(code) {
  const decls = [];
  const clean = stripComments(code);
  const re = /\bexport\b\s+(type|interface|enum|const|function)\b/g;
  let cursor = 0;
  let match;
  while ((match = re.exec(clean)) !== null) {
    if (match.index < cursor) {
      // Match falls inside a previously captured body; keep searching forward.
      re.lastIndex = cursor;
      continue;
    }
    const kind = match[1];
    let i = skipWhitespace(clean, re.lastIndex); // positioned at the declaration name
    const name = readIdentifier(clean, i);
    i += name.length;
    i = skipWhitespace(clean, i);

    let segment;
    if (kind === 'function') {
      const braceAt = scanTo(clean, i, '{');
      segment = clean.slice(match.index, braceAt).trimEnd() + ' { … }';
      cursor = braceAt;
    } else if (kind === 'interface' || kind === 'enum') {
      const openBrace = scanTo(clean, i, '{');
      let depth = 1;
      let j = openBrace + 1;
      let str = null;
      for (; j < clean.length; j++) {
        const ch = clean[j];
        if (str) {
          if (ch === '\\') {
            j++;
            continue;
          }
          if (ch === str) str = null;
          continue;
        }
        if (ch === '"' || ch === "'" || ch === '`') {
          str = ch;
          continue;
        }
        if (ch === '{') depth++;
        else if (ch === '}') {
          depth--;
          if (depth === 0) break;
        }
      }
      segment = clean.slice(match.index, j + 1).trim();
      cursor = j + 1;
    } else {
      // type or const: scan to the terminating ';' at depth 0
      let scanFrom = i;
      if (kind === 'const') {
        const eq = clean.indexOf('=', i);
        if (eq !== -1) scanFrom = eq + 1;
      }
      const end = scanTo(clean, scanFrom, ';');
      segment = clean.slice(match.index, end + 1);
      cursor = end + 1;
    }

    decls.push({
      name: name || '<anonymous>',
      kind,
      signature: compactSignature(segment),
    });
    re.lastIndex = cursor; // continue searching after this segment
  }
  return decls;
}

function signatureFileSection(relPath) {
  // engine/types entries carry the `src/` prefix (root-relative); lib entries are src-relative.
  const fullPath = relPath.startsWith('src/') ? path.join(ROOT, relPath) : path.join(SRC, relPath);
  const displayPath = relPath.startsWith('src/') ? relPath : `src/${relPath}`;
  if (!fs.existsSync(fullPath)) return null;
  const code = fs.readFileSync(fullPath, 'utf8');
  const decls = extractDeclarations(code);
  const lines = [`### \`${displayPath}\``, '', '```ts'];
  if (decls.length === 0) lines.push('// no exported declarations');
  else for (const d of decls) lines.push(d.signature);
  lines.push('```', '');
  return lines.join('\n');
}

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const allFiles = fs.existsSync(SRC) ? collectSourceFiles(SRC) : [];
  const sigPaths = [];
  for (const dir of SIGNATURE_DIRS) {
    const dirFull = path.join(ROOT, dir);
    if (fs.existsSync(dirFull)) {
      for (const file of collectSourceFiles(dirFull))
        sigPaths.push(path.join(dir, file).replace(/\\/g, '/'));
    }
  }
  for (const file of SIGNATURE_FILES) {
    if (fs.existsSync(path.join(SRC, file))) sigPaths.push(file);
  }

  const out = [];
  out.push('# Codebase Snapshot');
  out.push('');
  // No timestamp: output must be a pure function of the source tree so that
  // concurrent branches regenerating it don't produce merge conflicts.
  out.push('Auto-generated by `scripts/generate-snapshot.mjs`. Do not edit by hand.');
  out.push('Regenerate with: `node scripts/generate-snapshot.mjs`');
  out.push('');
  out.push('Scope: `src/` (excludes `*.test.*` and `*.stories.*`).');
  out.push('');
  out.push('## Active Source Files');
  out.push('');
  if (allFiles.length === 0) out.push('_none_');
  else for (const rel of allFiles) out.push(`- \`src/${rel}\``);
  out.push('');
  out.push('## Exported Signatures');
  out.push('');
  out.push(
    'Exported `type`, `interface`, `enum`, `const`, and `function` signatures from `src/engine/`, `src/types/` (if present), and `src/lib/featureFlags.ts`. Function bodies and large static values are truncated.'
  );
  out.push('');
  for (const rel of sigPaths) {
    const section = signatureFileSection(rel);
    if (section) out.push(section);
  }
  out.push('---');
  out.push('End of snapshot.');

  fs.writeFileSync(OUT_FILE, out.join('\n') + '\n', 'utf8');
  console.log(
    `Wrote ${OUT_FILE} (${allFiles.length} source files, ${sigPaths.length} signature sections)`
  );
}

main();
