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
import { ReservationAccessTokenStore } from '../../application/ports/reservation-access-token.store.js'
import { RESERVATION_TOKEN_HEADER } from './reservation-access-token.guard.js'
import {
  ListCourtsQuery,
  type ListCourtsQueryResult,
} from '../../application/ports/list-courts.query.js'
import { Sport } from '../../domain/court/sport.enum.js'

describe('CourtController', () => {
  const testController = useTestController(CourtController)
  let reserveCourtUseCase: DeepMocked<ReserveCourtUseCase>
  let cancelReservationUseCase: DeepMocked<CancelReservationUseCase>
  let reservationAccessTokenStore: DeepMocked<ReservationAccessTokenStore>
  let listCourtsQuery: DeepMocked<ListCourtsQuery>

  beforeAll(() => {
    reserveCourtUseCase = testController.moduleRef.get(ReserveCourtUseCase)
    cancelReservationUseCase = testController.moduleRef.get(
      CancelReservationUseCase,
    )
    reservationAccessTokenStore = testController.moduleRef.get(
      ReservationAccessTokenStore,
    )
    listCourtsQuery = testController.moduleRef.get(ListCourtsQuery)
  })

  describe('GET /court', () => {
    it('should answer 200 with the courts from the query', async () => {
      const courts: ListCourtsQueryResult[] = [
        {
          uuid: newUuid<CourtUuid>(),
          name: 'Court A',
          sport: Sport.TENNIS,
        },
      ]
      listCourtsQuery.execute.mockResolvedValue(courts)

      const response = await request(testController.app.getHttpServer())
        .get('/court')
        .expect(200)

      expect(response.body).toEqual(courts)
    })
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
    const cancellationUrl = `/court/${courtUuid}/reservation/${reservationUuid}/cancellation`
    const token = 'made-up-token'

    beforeEach(() => {
      reservationAccessTokenStore.verify.mockResolvedValue(true)
    })

    it('should cancel the reservation as its customer', async () => {
      await request(testController.app.getHttpServer())
        .post(cancellationUrl)
        .set(RESERVATION_TOKEN_HEADER, token)
        .expect(204)

      expect(cancelReservationUseCase.execute).toHaveBeenCalledExactlyOnceWith(
        courtUuid,
        reservationUuid,
        CancellationRequester.CUSTOMER,
      )
    })

    it('should answer 404 without canceling when the request has no token', async () => {
      await request(testController.app.getHttpServer())
        .post(cancellationUrl)
        .expect(404)

      expect(cancelReservationUseCase.execute).not.toHaveBeenCalled()
    })

    it('should reject an invalid court uuid in the URL', async () => {
      await request(testController.app.getHttpServer())
        .post(`/court/not-a-uuid/reservation/${reservationUuid}/cancellation`)
        .set(RESERVATION_TOKEN_HEADER, token)
        .expect(400)

      expect(cancelReservationUseCase.execute).not.toHaveBeenCalled()
    })
  })
})
