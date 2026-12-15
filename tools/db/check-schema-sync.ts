// Fails when the Drizzle schema has changes that no migration captures.
// Neither `drizzle-kit check` nor `drizzle-kit generate --explain` exits with an
// error in that case: check only warns, and the dry run of generate exits 0 too.
// The status in the JSON that generate prints is what tells, so this reads it.
//
// Usage: drizzle-kit generate --explain --output json | node tools/db/check-schema-sync.ts

import { text } from 'node:stream/consumers'

/** A line break, on Windows (`\r\n`) or elsewhere (`\n`). */
const LINE_BREAK = /\r?\n/

interface GenerateResponse {
  status?: string
}

const output = (await text(process.stdin)).trim()
const lastLine = output.split(LINE_BREAK).at(-1) ?? ''

function fail(message: string): never {
  process.stderr.write(`${message}\n`)
  process.exit(1)
}

let response: GenerateResponse
try {
  response = JSON.parse(lastLine) as GenerateResponse
} catch {
  fail(`Could not read the output of drizzle-kit:\n${output}`)
}

switch (response.status) {
  case 'no_changes':
    process.stdout.write('The schema matches the migrations.\n')
    break
  case 'ok':
  case 'missing_hints':
    fail(
      'The schema has changes that no migration captures. Run `pnpm db:generate` and commit the migration.\n'
      + 'To see the missing statements: pnpm exec drizzle-kit generate --explain',
    )
  default:
    fail(`drizzle-kit failed:\n${output}`)
}
