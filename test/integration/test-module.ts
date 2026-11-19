import type { ModuleMetadata } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { Test, type TestingModule } from '@nestjs/testing'
import { DatabaseModule } from '../../src/database/database.module.js'

/**
 * Compiles the given modules with the application's real DatabaseModule, which
 * connects to the test database (vitest.config.int.ts points POSTGRES_DB at
 * it). For use case tests, which cannot import the adapters to build the use
 * case by hand. No HTTP server is started. Close the module after the tests.
 */
export const createTestModule = (
  imports: NonNullable<ModuleMetadata['imports']>,
): Promise<TestingModule> =>
  Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({ isGlobal: true }),
      DatabaseModule,
      ...imports,
    ],
  }).compile()
