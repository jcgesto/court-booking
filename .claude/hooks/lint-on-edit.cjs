#!/usr/bin/env node
// PostToolUse hook: format and lint a single .ts file right after Claude edits it (tools/format.ts, which repeats oxlint --fix with the @stylistic rules, then a last oxlint run).
// Exit 2 surfaces remaining lint errors back to Claude so they get fixed in-flow.
// Also detects when the autofix stripped an import the edit itself just added (unused-import fix) and turns that silent breakage into a loud exit 2.
// Adapted from claims-ecs-service/.claude/hooks/lint-on-edit.js.
const { execSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { dirname } = require('node:path');
const { projectCheckoutRootOf } = require('./lib/project-checkout-root.cjs');

// Extracts module → imported-identifier sets from file content. Side-effect imports carry no identifiers and are ignored.
function importsByModule(content) {
  const map = new Map();
  const importRe = /import\s+(?:type\s+)?([\s\S]*?)\s+from\s+['"]([^'"]+)['"]/g;
  let match;
  while ((match = importRe.exec(content))) {
    const [, clause, moduleName] = match;
    const names = map.get(moduleName) ?? new Set();
    const named = clause.match(/\{([\s\S]*?)\}/);
    if (named) {
      for (const part of named[1].split(',')) {
        const name = part.trim().split(/\s+as\s+/).pop()?.replace(/^type\s+/, '').trim();
        if (name) names.add(name);
      }
    }
    for (const part of clause.replace(/\{[\s\S]*?\}/, '').split(',')) {
      const name = part.trim().replace(/^\*\s*as\s+/, '').replace(/^type\s+/, '').trim();
      if (name) names.add(name);
    }
    if (names.size > 0) map.set(moduleName, names);
  }
  return map;
}

// Imports present before the fix but gone after, restricted to identifiers that appear in the text this edit added, so legitimate cleanups stay silent.
function strippedJustAddedImports(before, after, addedText) {
  const beforeImports = importsByModule(before);
  const afterImports = importsByModule(after);
  const stripped = [];
  for (const [moduleName, names] of beforeImports) {
    const surviving = afterImports.get(moduleName) ?? new Set();
    for (const name of names) {
      if (!surviving.has(name) && addedText.includes(name)) {
        stripped.push(`${name} (from '${moduleName}')`);
      }
    }
  }
  return stripped;
}

function addedTextFromToolInput(toolInput) {
  if (typeof toolInput?.new_string === 'string') return toolInput.new_string;
  if (typeof toolInput?.content === 'string') return toolInput.content;
  if (Array.isArray(toolInput?.edits)) {
    return toolInput.edits.map((edit) => edit?.new_string ?? '').join('\n');
  }
  return '';
}

function readFileOrEmpty(filePath) {
  try {
    return readFileSync(filePath, 'utf8');
  } catch {
    return '';
  }
}

function run(command, cwd) {
  try {
    execSync(command, { cwd, stdio: 'pipe' });
    return '';
  } catch (error) {
    return `${error.stdout || ''}${error.stderr || ''}`.trim() || `Command failed: ${command}`;
  }
}

let input = '';
process.stdin.on('data', (chunk) => (input += chunk));
process.stdin.on('end', () => {
  let data;
  try {
    data = JSON.parse(input);
  } catch {
    process.exit(0); // malformed payload: never block on it
  }

  const filePath = data?.tool_input?.file_path;
  if (!filePath || !/\.ts$/.test(filePath)) {
    process.exit(0);
  }

  const root = projectCheckoutRootOf(dirname(filePath));
  if (!root) {
    process.exit(0); // a file of another repo follows that repo's own tooling
  }

  const beforeFix = readFileOrEmpty(filePath);
  const formatFailure = run(`node tools/format.ts "${filePath}"`, root);
  const lintFailure = run(`pnpm exec oxlint --type-aware --fix --deny-warnings "${filePath}"`, root);
  const afterFix = readFileOrEmpty(filePath);

  const stripped = strippedJustAddedImports(beforeFix, afterFix, addedTextFromToolInput(data?.tool_input));
  if (stripped.length > 0) {
    console.error(
      [
        `The lint autofix REMOVED import(s) this edit just added to ${filePath} because nothing uses them yet:`,
        ...stripped.map((entry) => `  - ${entry}`),
        '',
        'Re-add each one TOGETHER WITH the code that uses it, in a single edit.',
      ].join('\n'),
    );
    process.exit(2);
  }

  if (formatFailure || lintFailure) {
    console.error(`Format/lint failed for ${filePath}:\n${[formatFailure, lintFailure].filter(Boolean).join('\n')}`);
    process.exit(2);
  }

  process.exit(0);
});
