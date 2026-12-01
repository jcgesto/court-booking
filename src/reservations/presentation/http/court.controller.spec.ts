import { faker } from '@faker-js/faker'
import type { DeepMocked } from '@golevelup/ts-vitest'
import request from 'supertest'
import { useTestController } from '../../../../test/controller/test-controller.js'
import { CourtController } from './court.controller.js'
import { ReserveCourtUseCase } from '../../application/use-cases/reserve-court.use-case.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import type { CourtUuid } from '../../domain/court/court-uuid.type.js'
import { getReserveCourtBody } from '../../testing/court-request.fixtures.js'
import { CancelReservationUseCase } from '../../application/use-cases/cancel-reservation.use-case.js'
import { CancellationRequester } from '../../application/use-cases/cancellation-requester.enum.js'
import type { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { ReservationNotFoundError } from '../../domain/court/reservation-not-found.error.js'

describe('CourtController', () => {
  const testController = useTestController(CourtController)
  let reserveCourtUseCase: DeepMocked<ReserveCourtUseCase>
  let cancelReservationUseCase: DeepMocked<CancelReservationUseCase>

  beforeAll(() => {
    reserveCourtUseCase = testController.moduleRef.get(ReserveCourtUseCase)
    cancelReservationUseCase = testController.moduleRef.get(
      CancelReservationUseCase,
    )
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

  describe('POST /court/:courtUuid/reservation/:reservationUuid/cancellation', () => {
    const courtUuid = newUuid<CourtUuid>()
    const reservationUuid = newUuid<ReservationUuid>()

    it('should cancel the reservation as its customer', async () => {
      await request(testController.app.getHttpServer())
        .post(`/court/${courtUuid}/reservation/${reservationUuid}/cancellation`)
        .expect(204)

      expect(cancelReservationUseCase.execute).toHaveBeenCalledExactlyOnceWith(
        courtUuid,
        reservationUuid,
        CancellationRequester.CUSTOMER,
      )
    })

    it.each([
      [
        'court',
        `/court/not-a-uuid/reservation/${reservationUuid}/cancellation`,
      ],
      [
        'reservation',
        `/court/${courtUuid}/reservation/not-a-uuid/cancellation`,
      ],
    ])('should reject an invalid %s uuid in the URL', async (_, url) => {
      await request(testController.app.getHttpServer()).post(url).expect(400)

      expect(cancelReservationUseCase.execute).not.toHaveBeenCalled()
    })

    it('should answer 404 for a reservation that is not in the court', async () => {
      cancelReservationUseCase.execute.mockRejectedValue(
        new ReservationNotFoundError(),
      )

      await request(testController.app.getHttpServer())
        .post(`/court/${courtUuid}/reservation/${reservationUuid}/cancellation`)
        .expect(404)
    })
  })
})
