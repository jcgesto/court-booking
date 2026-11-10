// Shared by the hooks that run repo commands. In a worktree session `CLAUDE_PROJECT_DIR` is the main checkout, so a hook must find the checkout it is actually working in instead of trusting that variable.
const { execSync } = require('node:child_process');

const projectDir = process.env.CLAUDE_PROJECT_DIR || process.cwd();

function gitRevParse(dir, flag) {
  return execSync(`git rev-parse --path-format=absolute ${flag}`, {
    cwd: dir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
}

// Returns the root of the checkout of this project (the main one or any of its worktrees) that contains `dir`, or null when `dir` is in another repo, outside git, or missing.
function projectCheckoutRootOf(dir) {
  try {
    if (gitRevParse(dir, '--git-common-dir') !== gitRevParse(projectDir, '--git-common-dir')) {
      return null;
    }
    return gitRevParse(dir, '--show-toplevel');
  } catch {
    return null;
  }
}

module.exports = { projectDir, projectCheckoutRootOf };
