import type { ModuleMetadata } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { Test, type TestingModule } from '@nestjs/testing'
import { DatabaseModule } from '../../src/database/database.module.js'

/** A provider to replace, wherever it is declared, with the given value. */
export interface ProviderOverride {
  provide: unknown
  useValue: unknown
}

/**
 * Compiles the given modules with the application's real DatabaseModule, which
 * connects to the test database (vitest.config.int.ts points POSTGRES_DB at
 * it). For use case tests, which cannot import the adapters to build the use
 * case by hand. No HTTP server is started. Close the module after the tests.
 *
 * `overrides` replaces providers for the boundaries the project does not
 * control, such as Stripe. They are applied with `overrideProvider`, because a
 * provider added to the root module would not reach the modules that declare
 * their own.
 */
export const createTestModule = (
  imports: NonNullable<ModuleMetadata['imports']>,
  overrides: ProviderOverride[] = [],
): Promise<TestingModule> => {
  const builder = Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({ isGlobal: true }),
      DatabaseModule,
      ...imports,
    ],
  })

  for (const { provide, useValue } of overrides) {
    builder.overrideProvider(provide).useValue(useValue)
  }

  return builder.compile()
}
