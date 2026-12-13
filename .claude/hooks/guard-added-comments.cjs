#!/usr/bin/env node
// Stop hook: blocks once when the comment lines added since HEAD in src/ (tests excluded) have not been reviewed.
// It reads the git diff instead of each edit, so it also sees files changed by scripts.
// The same set of lines passes the second time: by then they have been removed or justified in the reply.
const { execSync } = require('node:child_process');
const { readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const { projectDir, projectCheckoutRootOf } = require('./lib/project-checkout-root.cjs');

const TEST_FILE = /\.(spec|int-spec|e2e-spec)\.ts$/;
const COMMENT = /^\s*(\/\/|\/\*|\*)|\s\/\/\s/;
const ALLOWED = [
  /^\s*\/\*\*\s*$/, // a bare JSDoc opening
  /^\s*\*\/\s*$/, // a bare closing
  /^\s*\*\s*$/, // an empty JSDoc line
  /\/\/\s*TODO\b/,
  /(oxlint|eslint)-disable/,
  /@ts-expect-error/,
];

const LADDER = `Comment lines added in src/ (tests excluded). For each one, go down this ladder and stop at the first step that works:
1. A better name for the variable, function or constant, that says it.
2. A function or a named boolean whose name says it.
3. A test that pins the behaviour.
4. The fact's natural home: the JSDoc of the declaration it describes, the error's message, docs/.
5. Only then a comment, for what the code cannot say: a constraint from outside (Stripe, PostgreSQL, Nest), a reason that is not obvious, or a TODO. Justify each comment you keep in your reply.
A comment never paraphrases the code, tells its history, speculates about the future or justifies your choices. See .claude/rules/comments.md.`;

function readPayload() {
  try {
    return JSON.parse(readFileSync(0, 'utf8'));
  } catch {
    return {};
  }
}

function git(args, cwd) {
  return execSync(`git ${args}`, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 });
}

function isCheckedFile(file) {
  return file.startsWith('src/') && file.endsWith('.ts') && !TEST_FILE.test(file);
}

function isFlagged(line) {
  return COMMENT.test(line) && !ALLOWED.some((pattern) => pattern.test(line));
}

function addedLinesOfTrackedFiles(root) {
  const diff = git('diff HEAD --unified=0 --no-color --no-ext-diff -- src', root);
  const addedLines = [];
  let file = null;
  let lineNumber = 0;

  for (const line of diff.split('\n')) {
    if (line.startsWith('+++ ')) {
      file = line.startsWith('+++ b/') ? line.slice(6) : null;
      continue;
    }
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (hunk) {
      lineNumber = Number(hunk[1]);
      continue;
    }
    if (line.startsWith('+') && file) {
      addedLines.push({ file, lineNumber, text: line.slice(1) });
      lineNumber += 1;
    }
  }

  return addedLines;
}

function linesOfUntrackedFiles(root) {
  return git('ls-files --others --exclude-standard -- src', root)
    .split('\n')
    .filter(Boolean)
    .flatMap((file) =>
      readFileSync(path.join(root, file), 'utf8')
        .split(/\r?\n/)
        .map((text, index) => ({ file, lineNumber: index + 1, text })));
}

const payload = readPayload();
const root = projectCheckoutRootOf(payload.cwd || projectDir) || projectDir;

let flaggedLines;
try {
  flaggedLines = [...addedLinesOfTrackedFiles(root), ...linesOfUntrackedFiles(root)]
    .filter(({ file, text }) => isCheckedFile(file) && isFlagged(text));
} catch {
  process.exit(0); // no git or no HEAD: nothing to compare with
}

if (flaggedLines.length === 0) {
  process.exit(0);
}

const statePath = path.join(git('rev-parse --path-format=absolute --git-dir', root).trim(), 'claude-comment-guard');
const fingerprint = flaggedLines.map(({ file, text }) => `${file}\t${text.trim()}`).sort().join('\n');
let reviewedFingerprint = '';
try {
  reviewedFingerprint = readFileSync(statePath, 'utf8');
} catch {
  // first review in this checkout
}

if (fingerprint === reviewedFingerprint) {
  process.exit(0);
}

writeFileSync(statePath, fingerprint);
const list = flaggedLines.map(({ file, lineNumber, text }) => `${file}:${lineNumber}: ${text.trim()}`).join('\n');
console.error(`${LADDER}\n\n${list}`);
process.exit(2);
