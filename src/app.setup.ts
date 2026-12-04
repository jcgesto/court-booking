import {
  type INestApplication,
  StandardSchemaValidationPipe,
} from '@nestjs/common'
import { HttpAdapterHost } from '@nestjs/core'
import { SafeConsoleLogger } from './shared/infrastructure/logging/safe-console.logger.js'
import { reservationsHttpStatus } from './reservations/presentation/http/reservations.http-status.js'
import { DomainErrorFilter } from './shared/presentation/http/domain-error.filter.js'

/**
 * Configuration applied to the Nest application at startup. main.ts and the
 * tests that start the application share it, so tests run the app exactly as
 * production does.
 */
export function configureApp(app: INestApplication): void {
  app.useLogger(new SafeConsoleLogger())
  app.useGlobalPipes(new StandardSchemaValidationPipe({}))

  const { httpAdapter } = app.get(HttpAdapterHost)
  app.useGlobalFilters(
    new DomainErrorFilter(httpAdapter, [...reservationsHttpStatus]),
  )
}
