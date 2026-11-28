import {
  type ArgumentsHost,
  Catch,
  HttpException,
  type HttpServer,
  HttpStatus,
  Logger,
} from '@nestjs/common'
import { BaseExceptionFilter } from '@nestjs/core'
import { STATUS_CODES } from 'node:http'
import { DomainError } from '../../domain/domain.error.js'

type DomainErrorClass = abstract new (...args: never[]) => DomainError

/** A context's HTTP contract: the status the API answers for each error. */
export type HttpStatusByError = ReadonlyArray<
  readonly [DomainErrorClass, HttpStatus]
>

/**
 * Turns a mapped DomainError into an HttpException and hands it to Nest's
 * filter, so every error response has the same shape. A mapped one with a 5xx
 * status is logged too, since Nest's filter does not log an HttpException. An
 * unmapped one is handed over unchanged: 500, and Nest's filter logs it.
 */
@Catch(DomainError)
export class DomainErrorFilter extends BaseExceptionFilter {
  private static readonly errorLogger = new Logger(DomainErrorFilter.name)

  constructor(
    applicationRef: HttpServer,
    private readonly statusByError: HttpStatusByError,
  ) {
    super(applicationRef)
  }

  override catch(error: DomainError, host: ArgumentsHost): void {
    const status = this.statusByError.find(
      ([errorClass]) => error instanceof errorClass,
    )?.[1]

    if (status === undefined) {
      super.catch(error, host)
      return
    }

    // The message and code of a DomainError never carry personal data
    // (see "Errors" in docs/architecture.md).
    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      DomainErrorFilter.errorLogger.error(
        `${error.code}: ${error.message}`,
        error.stack,
      )
    }

    // createBody, as Nest's built-in exceptions do, so the body carries
    // `error` (the status reason phrase) like Zod's 400s.
    const body = HttpException.createBody(
      error.message,
      STATUS_CODES[status] ?? String(status),
      status,
      error.code,
    )
    super.catch(new HttpException(body, status, { cause: error }), host)
  }
}
