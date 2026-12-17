// Formats TypeScript with oxlint's fixes, @stylistic's included, until nothing changes.
// oxlint applies one pass of fixes per run, and a fix can uncover others (the count can
// go up between passes). After each pass a run without --fix reports what is left, since the
// report of a --fix run leaves out what that pass fixed; it stops when that report is empty
// or the same as the last one.
//
// Usage: node tools/format.ts [paths...] (by default, the code that `pnpm lint` checks)

import { execSync } from 'node:child_process'

/** A line break, on Windows (`\r\n`) or elsewhere (`\n`). */
const LINE_BREAK = /\r?\n/
/** Where a line of oxlint's output reports a problem: the line and column, then `error` or `warning`, as in `src/order.ts:12:5: error style/no-inline-regex: …`. */
const PROBLEM_LINE = /:\d+:\d+: (error|warning) /

const MAX_PASSES = 10
const DEFAULT_PATHS = [
  'src/',
  'test/',
  'tools/',
  'drizzle.config.ts',
  'vitest.config.ts',
  'vitest.config.int.ts',
  'vitest.config.e2e.ts',
]

const paths = process.argv.length > 2
  ? process.argv.slice(2)
  : DEFAULT_PATHS
const quotedPaths = paths.map((path) => `"${path}"`).join(' ')

const oxlint = (flags: string): string => {
  let output: string

  try {
    output = execSync(`pnpm exec oxlint --type-aware ${flags} ${quotedPaths}`, {
      encoding: 'utf8',
      stdio: 'pipe',
    })
  } catch (error) {
    // oxlint exits with an error while problems are left: its output is still the report.
    const {
      stdout,
      stderr,
    } = error as {
      stdout: string
      stderr: string
    }
    output = `${stdout}${stderr}`
  }

  // One line per problem left: `path:line:column: error rule: message`.
  return output
    .split(LINE_BREAK)
    .filter((line) => PROBLEM_LINE.test(line))
    .join('\n')
}

let previous: string | undefined

for (let pass = 0; pass < MAX_PASSES; pass++) {
  oxlint('--fix')
  const remaining = oxlint('')

  if (remaining === '' || remaining === previous) {
    break
  }

  previous = remaining
}
