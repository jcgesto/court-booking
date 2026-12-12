import type { ModuleMetadata } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { Test, type TestingModule } from '@nestjs/testing'
import { InMemoryMailTransport, MailTransport } from '@nestjs/mail'
import { DatabaseModule } from '../../src/shared/infrastructure/database/database.module.js'
import { EmailModule } from '../../src/shared/infrastructure/email/email.module.js'

/** A provider to replace, wherever it is declared, with the given value. */
export interface ProviderOverride {
  provide: unknown
  useValue: unknown
}

/**
 * Call at the top of a use case test file. It compiles the given modules with
 * the application's real DatabaseModule, which connects to the test database
 * (vitest.config.int.ts points POSTGRES_DB at it), and its EmailModule, whose
 * emails are kept in an `InMemoryMailTransport` instead of being written,
 * before the file's tests and closes them at the end. For use case tests,
 * which cannot import the adapters to build the use case by hand. No HTTP
 * server is started. The module is read through the returned object once the
 * tests run.
 *
 * `overrides` replaces providers for the boundaries the project does not
 * control, such as Stripe. They are applied with `overrideProvider`, because a
 * provider added to the root module would not reach the modules that declare
 * their own.
 */
export const useTestModule = (
  imports: NonNullable<ModuleMetadata['imports']>,
  overrides: ProviderOverride[] = [],
): { readonly moduleRef: TestingModule } => {
  let moduleRef: TestingModule | undefined

  beforeAll(async () => {
    const builder = Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        DatabaseModule,
        EmailModule,
        ...imports,
      ],
    })

    builder
      .overrideProvider(MailTransport)
      .useValue(new InMemoryMailTransport())

    for (const {
      provide,
      useValue,
    } of overrides) {
      builder.overrideProvider(provide).useValue(useValue)
    }

    moduleRef = await builder.compile()
  })

  afterAll(async () => {
    await moduleRef?.close()
  })

  return {
    get moduleRef() {
      if (!moduleRef) {
        throw new Error('The test module is only available inside the tests.')
      }
      return moduleRef
    },
  }
}
