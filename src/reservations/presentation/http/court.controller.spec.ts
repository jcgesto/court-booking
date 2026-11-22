import { faker } from '@faker-js/faker'
import { createMock, type DeepMocked } from '@golevelup/ts-vitest'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import type { App } from 'supertest/types.js'
import { CourtController } from './court.controller.js'
import { configureApp } from '../../../app.setup.js'
import { CreateEmptyCourtUseCase } from '../../application/use-cases/create-empty-court.use-case.js'
import { ReserveCourtUseCase } from '../../application/use-cases/reserve-court.use-case.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import type { CourtUuid } from '../../domain/court/court-uuid.type.js'
import {
  getCreateCourtBody,
  getReserveCourtBody,
} from '../../testing/court-request.fixtures.js'

describe('CourtController', () => {
  let app: INestApplication<App>
  let createEmptyCourtUseCase: DeepMocked<CreateEmptyCourtUseCase>
  let reserveCourtUseCase: DeepMocked<ReserveCourtUseCase>

  beforeAll(async () => {
    // useMocker replaces every dependency of the controller with a mock.
    const moduleRef = await Test.createTestingModule({
      controllers: [CourtController],
    })
      .useMocker(() => createMock())
      .compile()

    createEmptyCourtUseCase = moduleRef.get(CreateEmptyCourtUseCase)
    reserveCourtUseCase = moduleRef.get(ReserveCourtUseCase)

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

  describe('POST /court', () => {
    it('should create a court with the request body', async () => {
      const body = getCreateCourtBody()

      await request(app.getHttpServer()).post('/court').send(body).expect(201)

      expect(createEmptyCourtUseCase.execute).toHaveBeenCalledExactlyOnceWith(
        body,
      )
    })

    it('should reject an invalid body', async () => {
      const body = { ...getCreateCourtBody(), name: undefined }

      await request(app.getHttpServer()).post('/court').send(body).expect(400)

      expect(createEmptyCourtUseCase.execute).not.toHaveBeenCalled()
    })
  })

  describe('POST /court/:courtUuid/reservation', () => {
    const courtUuid = newUuid<CourtUuid>()

    it('should reserve the court with the request body', async () => {
      const body = getReserveCourtBody()
      const checkoutUrl = faker.internet.url()
      reserveCourtUseCase.execute.mockResolvedValue(checkoutUrl)

      const response = await request(app.getHttpServer())
        .post(`/court/${courtUuid}/reservation`)
        .send(body)
        .expect(201)

      expect(reserveCourtUseCase.execute).toHaveBeenCalledExactlyOnceWith({
        courtUuid,
        ...body,
      })
      expect(response.text).toBe(checkoutUrl)
    })

    it('should reject an invalid body', async () => {
      const body = { ...getReserveCourtBody(), startTime: undefined }

      await request(app.getHttpServer())
        .post(`/court/${courtUuid}/reservation`)
        .send(body)
        .expect(400)

      expect(reserveCourtUseCase.execute).not.toHaveBeenCalled()
    })

    it('should reject an invalid court uuid in the URL', async () => {
      const body = getReserveCourtBody()

      await request(app.getHttpServer())
        .post('/court/not-a-uuid/reservation')
        .send(body)
        .expect(400)

      expect(reserveCourtUseCase.execute).not.toHaveBeenCalled()
    })
  })
})
