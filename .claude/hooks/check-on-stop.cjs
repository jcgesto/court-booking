#!/usr/bin/env node
// Stop hook: run `pnpm check` (tsc --noEmit) once when Claude finishes, but only if .ts files changed.
// Skips pure-conversation turns. Exit 2 blocks the stop and feeds the type errors back to Claude.
// Adapted from claims-ecs-service/.claude/hooks/check-on-stop.js.
const { execSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { projectDir, projectCheckoutRootOf } = require('./lib/project-checkout-root.cjs');

function readPayload() {
  try {
    return JSON.parse(readFileSync(0, 'utf8'));
  } catch {
    return {};
  }
}

const payload = readPayload();
const root = projectCheckoutRootOf(payload.cwd || projectDir) || projectDir;

function hasTsChanges() {
  try {
    const status = execSync('git status --porcelain', { cwd: root }).toString();
    return status
      .split('\n')
      .filter(Boolean)
      .some((line) => /\.ts$/.test(line.trim().split(/\s+/).pop() || ''));
  } catch {
    return true; // no git or error: don't silently skip the gate
  }
}

if (payload.stop_hook_active === true || !hasTsChanges()) {
  process.exit(0);
}

try {
  execSync('pnpm check', { cwd: root, stdio: 'pipe' });
  process.exit(0);
} catch (error) {
  const output = `${error.stdout || ''}${error.stderr || ''}`.trim();
  console.error(`Type check failed:\n${output}`);
  process.exit(2);
}
