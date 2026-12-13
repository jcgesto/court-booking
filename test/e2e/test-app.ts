import type { INestApplication } from '@nestjs/common'
import { InMemoryMailTransport, MailTransport } from '@nestjs/mail'
import { Test } from '@nestjs/testing'
import type { App } from 'supertest/types.js'
import { AppModule } from '../../src/app.module.js'
import { appOptions, configureApp } from '../../src/app.setup.js'
import type { ProviderOverride } from '../integration/test-module.js'

/**
 * Call at the top of an e2e test file. It starts the whole application, with
 * the same setup as main.ts, before the file's tests and closes it at the end.
 * Its emails are kept in an `InMemoryMailTransport` instead of being written.
 * The app is read through the returned object once the tests run.
 *
 * `overrides` replaces providers for the boundaries the project does not
 * control, such as Stripe (see `useTestModule`).
 */
export const useTestApp = (
  overrides: ProviderOverride[] = [],
): { readonly app: INestApplication<App> } => {
  let app: INestApplication<App> | undefined

  beforeAll(async () => {
    const builder = Test.createTestingModule({
      imports: [AppModule],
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

    const moduleRef = await builder.compile()

    app = moduleRef.createNestApplication(appOptions)
    configureApp(app)
    await app.init()
  })

  afterAll(async () => {
    await app?.close()
  })

  return {
    get app() {
      if (!app) {
        throw new Error('The test app is only available inside the tests.')
      }
      return app
    },
  }
}
