import { createMock } from '@golevelup/ts-vitest'
import type { INestApplication, Type } from '@nestjs/common'
import { Test, type TestingModule } from '@nestjs/testing'
import type { App } from 'supertest/types.js'
import { configureApp } from '../../src/app.setup.js'

/**
 * Call at the top of a controller test file. It starts an application with
 * only the given controller, with the same setup as main.ts, before the file's
 * tests and closes it at the end. Every dependency of the controller is
 * replaced with a mock (`useMocker` with `createMock`). The app, and the module
 * to get those mocks from, are read through the returned object once the tests
 * run.
 */
export const useTestController = (
  controller: Type,
): {
  readonly app: INestApplication<App>
  readonly moduleRef: TestingModule
} => {
  let moduleRef: TestingModule | undefined
  let app: INestApplication<App> | undefined

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({ controllers: [controller] })
      .useMocker(() => createMock())
      .compile()

    // The same option as main.ts: the Stripe webhook signature is verified
    // over the raw body.
    app = moduleRef.createNestApplication({ rawBody: true })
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
    get moduleRef() {
      if (!moduleRef) {
        throw new Error('The test module is only available inside the tests.')
      }
      return moduleRef
    },
  }
}
