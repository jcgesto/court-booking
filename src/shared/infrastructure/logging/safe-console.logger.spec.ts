import { ConsoleLogger, HttpStatus } from '@nestjs/common'
import { DrizzleQueryError } from 'drizzle-orm/errors'
import { DatabaseError } from 'pg'
import Stripe from 'stripe'
import { DomainError } from '../../domain/domain.error.js'
import { SafeConsoleLogger } from './safe-console.logger.js'

const PERSONAL_DATA = 'jane.doe@example.com'

class TestDomainError extends DomainError {
  readonly code = 'TEST_DOMAIN_ERROR'

  constructor() {
    super('A test domain rule failed.')
  }
}

const buildDatabaseError = (): DatabaseError => {
  const error = new DatabaseError(
    `duplicate key value violates unique constraint "customer_email_unique"`,
    0,
    'error',
  )
  error.code = '23505'
  error.constraint = 'customer_email_unique'
  error.table = 'customer'
  error.detail = `Key (email)=(${PERSONAL_DATA}) already exists.`
  return error
}

describe('SafeConsoleLogger', () => {
  const logger = new SafeConsoleLogger()

  const writeError = (...params: unknown[]): unknown[] => {
    const write = vi
      .spyOn(ConsoleLogger.prototype, 'error')
      .mockImplementation(() => {})
    logger.error(...(params as [unknown, ...unknown[]]))
    return write.mock.calls[0]
  }

  describe('when writing an error', () => {
    it('should write a Drizzle query error with its SQL and the codes of its PostgreSQL cause, without the values', () => {
      const error = new DrizzleQueryError(
        'insert into "customer" ("email") values ($1)',
        [],
        buildDatabaseError(),
      )

      const [written] = writeError(error)

      expect(written).toMatchObject({
        name: error.name,
        message: error.message,
        code: '23505',
        constraint: 'customer_email_unique',
        table: 'customer',
      })
      expect(JSON.stringify(written)).not.toContain(PERSONAL_DATA)
    })

    it('should write a PostgreSQL error with its codes and its stack frames, without its message or detail', () => {
      const error = buildDatabaseError()

      const [written] = writeError(error)

      expect(written).toMatchObject({
        code: '23505',
        constraint: 'customer_email_unique',
        table: 'customer',
        stack: expect.stringContaining('at '),
      })
      expect(JSON.stringify(written)).not.toContain(PERSONAL_DATA)
      expect(JSON.stringify(written)).not.toContain('duplicate key')
    })

    it('should write a Stripe error with its type, code, status and request id, without its message', () => {
      const error = new Stripe.errors.StripeInvalidRequestError({
        message: `Invalid email address: ${PERSONAL_DATA}`,
        type: 'invalid_request_error',
        code: 'email_invalid',
        statusCode: HttpStatus.BAD_REQUEST,
        requestId: 'req_test123',
      })

      const [written] = writeError(error)

      expect(written).toMatchObject({
        name: error.name,
        type: 'StripeInvalidRequestError',
        code: 'email_invalid',
        statusCode: HttpStatus.BAD_REQUEST,
        requestId: 'req_test123',
        stack: expect.stringContaining('at '),
      })
      expect(JSON.stringify(written)).not.toContain(PERSONAL_DATA)
    })

    it('should write a domain error with its code and its message', () => {
      const error = new TestDomainError()

      const [written] = writeError(error)

      expect(written).toMatchObject({
        name: 'TestDomainError',
        code: 'TEST_DOMAIN_ERROR',
        message: 'A test domain rule failed.',
      })
    })

    it('should write any other error with its name and its stack frames, without its message', () => {
      const error = new SyntaxError(`"${PERSONAL_DATA}" is not valid JSON`)

      const [written] = writeError(error)

      expect(written).toEqual({
        name: 'SyntaxError',
        stack: expect.stringContaining('at '),
      })
      expect(JSON.stringify(written)).not.toContain(PERSONAL_DATA)
    })
  })

  describe('when looking for errors', () => {
    it('should sanitize the errors inside objects and arrays, and keep everything else', () => {
      const [, written] = writeError('Error expiring reservation', {
        reservationUuid: 'a-made-up-uuid',
        errors: [new Error(PERSONAL_DATA)],
      })

      expect(written).toEqual({
        reservationUuid: 'a-made-up-uuid',
        errors: [{
          name: 'Error',
          stack: expect.stringContaining('at '),
        }],
      })
    })

    it('should write a message and a context without errors as they come', () => {
      const written = writeError('Plain message', 'SomeContext')

      expect(written).toEqual(['Plain message', 'SomeContext'])
    })

    it('should cut a cycle instead of walking it forever', () => {
      const cyclic: Record<string, unknown> = {
        reservationUuid: 'a-made-up-uuid',
      }
      cyclic.self = cyclic

      const [written] = writeError(cyclic)

      expect(written).toEqual({
        reservationUuid: 'a-made-up-uuid',
        self: '[Circular]',
      })
    })

    it('should stop walking past the maximum depth', () => {
      const [written] = writeError({ a: { b: { c: { error: new Error() } } } })

      expect(written).toEqual({ a: { b: { c: '[Max depth]' } } })
    })
  })

  it.each(['log', 'warn', 'debug', 'verbose', 'fatal'] as const)(
    'should sanitize the errors written with %s',
    (method) => {
      const write = vi
        .spyOn(ConsoleLogger.prototype, method)
        .mockImplementation(() => {})

      logger[method](new Error(PERSONAL_DATA))

      expect(JSON.stringify(write.mock.calls[0])).not.toContain(PERSONAL_DATA)
    },
  )
})
