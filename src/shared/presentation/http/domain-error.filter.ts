import {
  type ArgumentsHost,
  Catch,
  HttpException,
  type HttpServer,
  type HttpStatus,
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
 * filter, so every error response has the same shape. An unmapped one is
 * handed over unchanged: 500, and it is logged.
 */
@Catch(DomainError)
export class DomainErrorFilter extends BaseExceptionFilter {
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
