import {
  Controller,
  Get,
  HttpStatus,
  type INestApplication,
  Logger,
} from '@nestjs/common'
import { HttpAdapterHost } from '@nestjs/core'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import type { App } from 'supertest/types.js'
import { DomainError } from '../../domain/domain.error.js'
import { DomainErrorFilter } from './domain-error.filter.js'

class MappedError extends DomainError {
  readonly code = 'MAPPED'
}

class UnmappedError extends DomainError {
  readonly code = 'UNMAPPED'
}

class MappedServerError extends DomainError {
  readonly code = 'MAPPED_SERVER'
}

@Controller()
class ThrowingController {
  @Get('mapped')
  mapped(): void {
    throw new MappedError('Mapped.')
  }

  @Get('unmapped')
  unmapped(): void {
    throw new UnmappedError('Unmapped.')
  }

  @Get('mapped-server')
  mappedServer(): void {
    throw new MappedServerError('Mapped server.')
  }
}

describe('DomainErrorFilter', () => {
  let app: INestApplication<App>

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ThrowingController],
    }).compile()

    // No logger: the unmapped error would be logged as an unexpected failure.
    app = moduleRef.createNestApplication({ logger: false })
    const { httpAdapter } = app.get(HttpAdapterHost)
    app.useGlobalFilters(
      new DomainErrorFilter(httpAdapter, [
        [MappedError, HttpStatus.CONFLICT],
        [MappedServerError, HttpStatus.INTERNAL_SERVER_ERROR],
      ]),
    )
    await app.init()
  })

  afterAll(async () => {
    await app.close()
  })

  it('should answer a mapped error with its status, message and code', async () => {
    const response = await request(app.getHttpServer())
      .get('/mapped')
      .expect(HttpStatus.CONFLICT)

    expect(response.body).toEqual({
      statusCode: HttpStatus.CONFLICT,
      message: 'Mapped.',
      error: 'Conflict',
      errorCode: 'MAPPED',
    })
  })

  it(`should answer an unmapped error with ${HttpStatus.INTERNAL_SERVER_ERROR}`, async () => {
    const response = await request(app.getHttpServer())
      .get('/unmapped')
      .expect(HttpStatus.INTERNAL_SERVER_ERROR)

    expect(response.body).toEqual({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Internal server error',
    })
  })

  it('should log a mapped error with a 5xx status', async () => {
    const logError = vi.spyOn(Logger.prototype, 'error')

    await request(app.getHttpServer())
      .get('/mapped-server')
      .expect(HttpStatus.INTERNAL_SERVER_ERROR)

    expect(logError).toHaveBeenCalledWith(
      'MAPPED_SERVER: Mapped server.',
      expect.any(String),
    )
  })

  it('should not log a mapped error with a 4xx status', async () => {
    const logError = vi.spyOn(Logger.prototype, 'error')

    await request(app.getHttpServer())
      .get('/mapped')
      .expect(HttpStatus.CONFLICT)

    expect(logError).not.toHaveBeenCalled()
  })
})
