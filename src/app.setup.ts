import {
  type INestApplication,
  StandardSchemaValidationPipe,
} from '@nestjs/common'

/**
 * Configuration applied to the Nest application at startup. main.ts and the
 * tests that start the application share it, so tests run the app exactly as
 * production does.
 */
export function configureApp(app: INestApplication): void {
  app.useGlobalPipes(new StandardSchemaValidationPipe({}))
}
