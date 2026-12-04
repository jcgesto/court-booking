import { ConsoleLogger } from '@nestjs/common'
import { DrizzleQueryError } from 'drizzle-orm/errors'
import { DatabaseError } from 'pg'
import Stripe from 'stripe'
import { DomainError } from '../shared/domain/domain.error.js'

const MAX_DEPTH = 3

/**
 * Nest's console logger, writing every error it is given as an object with no personal data (`docs/privacy.md`).
 * It looks for errors in the message and in the parameters, inside plain objects and arrays up to MAX_DEPTH levels.
 * Text is written as it comes: an error turned into text before reaching the logger cannot be sanitized.
 */
export class SafeConsoleLogger extends ConsoleLogger {
  override log(message: unknown, ...optionalParams: unknown[]): void {
    super.log(this.sanitize(message), ...this.sanitizeEach(optionalParams))
  }

  override error(message: unknown, ...optionalParams: unknown[]): void {
    super.error(this.sanitize(message), ...this.sanitizeEach(optionalParams))
  }

  override warn(message: unknown, ...optionalParams: unknown[]): void {
    super.warn(this.sanitize(message), ...this.sanitizeEach(optionalParams))
  }

  override debug(message: unknown, ...optionalParams: unknown[]): void {
    super.debug(this.sanitize(message), ...this.sanitizeEach(optionalParams))
  }

  override verbose(message: unknown, ...optionalParams: unknown[]): void {
    super.verbose(this.sanitize(message), ...this.sanitizeEach(optionalParams))
  }

  override fatal(message: unknown, ...optionalParams: unknown[]): void {
    super.fatal(this.sanitize(message), ...this.sanitizeEach(optionalParams))
  }

  private sanitizeEach(values: unknown[]): unknown[] {
    return values.map((value) => this.sanitize(value))
  }

  /**
   * Replaces every error in the value with its loggable form.
   * @param ancestors The objects being walked above this value, to cut cycles.
   */
  private sanitize(
    value: unknown,
    depth = 0,
    ancestors = new WeakSet<object>(),
  ): unknown {
    if (value instanceof Error) {
      return this.toLoggable(value)
    }

    const isWalkable = Array.isArray(value) || this.isPlainObject(value)
    if (!isWalkable) {
      return value
    }
    if (ancestors.has(value)) {
      return '[Circular]'
    }
    if (depth >= MAX_DEPTH) {
      return '[Max depth]'
    }

    ancestors.add(value)
    const sanitized = Array.isArray(value)
      ? value.map((item) => this.sanitize(item, depth + 1, ancestors))
      : Object.fromEntries(
          Object.entries(value).map(([key, field]) => [
            key,
            this.sanitize(field, depth + 1, ancestors),
          ]),
        )
    ancestors.delete(value)

    return sanitized
  }

  private isPlainObject(value: unknown): value is Record<string, unknown> {
    if (typeof value !== 'object' || value === null) {
      return false
    }
    const prototype: unknown = Object.getPrototypeOf(value)
    return prototype === Object.prototype || prototype === null
  }

  /**
   * Keeps only what helps to debug an error without personal data (`docs/privacy.md`, "Logs").
   * Never anything from `cause`, except the codes of a database error.
   */
  private toLoggable(error: Error): Record<string, unknown> {
    if (error instanceof DrizzleQueryError) {
      // Its message and stack carry the SQL with placeholders, never the values (docs/database.md).
      return {
        name: error.name,
        message: error.message,
        stack: error.stack,
        ...this.toDatabaseCodes(error.cause),
      }
    }

    if (error instanceof DatabaseError) {
      return {
        name: error.name,
        stack: this.getStackFrames(error),
        ...this.toDatabaseCodes(error),
      }
    }

    if (error instanceof Stripe.errors.StripeError) {
      return {
        name: error.name,
        type: error.type,
        code: error.code,
        statusCode: error.statusCode,
        requestId: error.requestId,
        stack: this.getStackFrames(error),
      }
    }

    if (error instanceof DomainError) {
      // The project writes domain messages, never with personal data (docs/architecture.md, "Errors").
      return {
        name: error.name,
        code: error.code,
        message: error.message,
        stack: error.stack,
      }
    }

    return {
      name: error.name,
      stack: this.getStackFrames(error),
    }
  }

  private toDatabaseCodes(cause: unknown): Record<string, unknown> {
    if (!(cause instanceof DatabaseError)) {
      return {}
    }

    return {
      code: cause.code,
      constraint: cause.constraint,
      table: cause.table,
    }
  }

  /** The stack without its first lines, which repeat the message and could carry personal data. */
  private getStackFrames(error: Error): string | undefined {
    return error.stack
      ?.split('\n')
      .filter((line) => line.trimStart().startsWith('at '))
      .join('\n')
  }
}
