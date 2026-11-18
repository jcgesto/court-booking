import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import type { App } from 'supertest/types.js'
import { AppModule } from '../../src/app.module.js'
import { configureApp } from '../../src/app.setup.js'

/**
 * Call at the top of an e2e test file. It starts the whole application, with
 * the same setup as main.ts, before the file's tests and closes it at the end.
 * The app is read through the returned object once the tests run.
 */
export const useTestApp = (): { readonly app: INestApplication<App> } => {
  let app: INestApplication<App> | undefined

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile()

    app = moduleRef.createNestApplication()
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
