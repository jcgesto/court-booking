import { globSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { DomainError } from '../../../shared/domain/domain.error.js'
import { reservationsHttpStatus } from './reservations.http-status.js'

const CONTEXT_ROOT = join(import.meta.dirname, '../..')

const isDomainErrorClass = (value: unknown): value is typeof DomainError =>
  typeof value === 'function' && value.prototype instanceof DomainError

describe('reservationsHttpStatus', () => {
  it('should map every error of the reservations context', async () => {
    const files = globSync('**/*.error.ts', { cwd: CONTEXT_ROOT })
    const modules: Record<string, unknown>[] = await Promise.all(
      files.map((file) => import(pathToFileURL(join(CONTEXT_ROOT, file)).href)),
    )
    const errors = modules.flatMap(Object.values).filter(isDomainErrorClass)
    const mapped = new Set(reservationsHttpStatus.map(([error]) => error))

    expect(errors).not.toHaveLength(0)
    expect(
      errors.filter((error) => !mapped.has(error)).map((error) => error.name),
    ).toEqual([])
  })
})
