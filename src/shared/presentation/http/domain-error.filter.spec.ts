import {
  Controller,
  Get,
  HttpStatus,
  type INestApplication,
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
      new DomainErrorFilter(httpAdapter, [[MappedError, HttpStatus.CONFLICT]]),
    )
    await app.init()
  })

  afterAll(async () => {
    await app.close()
  })

  it('should answer a mapped error with its status, message and code', async () => {
    const response = await request(app.getHttpServer())
      .get('/mapped')
      .expect(409)

    expect(response.body).toEqual({
      statusCode: 409,
      message: 'Mapped.',
      error: 'Conflict',
      errorCode: 'MAPPED',
    })
  })

  it('should answer an unmapped error with 500', async () => {
    const response = await request(app.getHttpServer())
      .get('/unmapped')
      .expect(500)

    expect(response.body).toEqual({
      statusCode: 500,
      message: 'Internal server error',
    })
  })
})
