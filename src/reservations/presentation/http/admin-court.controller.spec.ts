import { createMock, type DeepMocked } from '@golevelup/ts-vitest'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import type { App } from 'supertest/types.js'
import { AdminCourtController } from './admin-court.controller.js'
import { configureApp } from '../../../app.setup.js'
import { CreateEmptyCourtUseCase } from '../../application/use-cases/create-empty-court.use-case.js'
import { getCreateCourtBody } from '../../testing/court-request.fixtures.js'

describe('AdminCourtController', () => {
  let app: INestApplication<App>
  let createEmptyCourtUseCase: DeepMocked<CreateEmptyCourtUseCase>

  beforeAll(async () => {
    // useMocker replaces every dependency of the controller with a mock.
    const moduleRef = await Test.createTestingModule({
      controllers: [AdminCourtController],
    })
      .useMocker(() => createMock())
      .compile()

    createEmptyCourtUseCase = moduleRef.get(CreateEmptyCourtUseCase)

    app = moduleRef.createNestApplication()
    configureApp(app)
    await app.init()
  })

  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterAll(async () => {
    await app.close()
  })

  describe('POST /admin/court', () => {
    it('should create a court with the request body', async () => {
      const body = getCreateCourtBody()

      await request(app.getHttpServer())
        .post('/admin/court')
        .send(body)
        .expect(201)

      expect(createEmptyCourtUseCase.execute).toHaveBeenCalledExactlyOnceWith(
        body,
      )
    })

    it('should reject an invalid body', async () => {
      const body = { ...getCreateCourtBody(), name: undefined }

      await request(app.getHttpServer())
        .post('/admin/court')
        .send(body)
        .expect(400)

      expect(createEmptyCourtUseCase.execute).not.toHaveBeenCalled()
    })
  })
})
