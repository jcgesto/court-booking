import { faker } from '@faker-js/faker'
import type { DeepMocked } from '@golevelup/ts-vitest'
import request from 'supertest'
import { useTestController } from '../../../../test/controller/test-controller.js'
import { CourtController } from './court.controller.js'
import { ReserveCourtUseCase } from '../../application/use-cases/reserve-court.use-case.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import type { CourtUuid } from '../../domain/court/court-uuid.type.js'
import { getReserveCourtBody } from '../../testing/court-request.fixtures.js'

describe('CourtController', () => {
  const testController = useTestController(CourtController)
  let reserveCourtUseCase: DeepMocked<ReserveCourtUseCase>

  beforeAll(() => {
    reserveCourtUseCase = testController.moduleRef.get(ReserveCourtUseCase)
  })

  describe('POST /court/:courtUuid/reservation', () => {
    const courtUuid = newUuid<CourtUuid>()

    it('should reserve the court with the request body', async () => {
      const body = getReserveCourtBody()
      const checkoutUrl = faker.internet.url()
      reserveCourtUseCase.execute.mockResolvedValue(checkoutUrl)

      const response = await request(testController.app.getHttpServer())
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

      await request(testController.app.getHttpServer())
        .post(`/court/${courtUuid}/reservation`)
        .send(body)
        .expect(400)

      expect(reserveCourtUseCase.execute).not.toHaveBeenCalled()
    })

    it('should reject an invalid court uuid in the URL', async () => {
      const body = getReserveCourtBody()

      await request(testController.app.getHttpServer())
        .post('/court/not-a-uuid/reservation')
        .send(body)
        .expect(400)

      expect(reserveCourtUseCase.execute).not.toHaveBeenCalled()
    })
  })
})
