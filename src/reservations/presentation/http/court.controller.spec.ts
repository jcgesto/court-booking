import { PaymentChannel } from '../../domain/shared/payment-channel.enum.js'
import { faker } from '@faker-js/faker'
import type { DeepMocked } from '@golevelup/ts-vitest'
import { HttpStatus } from '@nestjs/common'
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
import {
  GetCourtReservationQuery,
  type GetCourtReservationQueryResult,
} from '../../application/ports/get-court-reservation.query.js'
import { ReservationStatus } from '../../domain/shared/reservation-status.enum.js'
import { PaymentStatus } from '../../domain/payment/payment-status.enum.js'
import {
  ListCourtReservationsUseCase,
  type ListCourtReservationsUseCaseResult,
} from '../../application/use-cases/list-court-reservations.use-case.js'

describe('CourtController', () => {
  const testController = useTestController(CourtController)
  let reserveCourtUseCase: DeepMocked<ReserveCourtUseCase>
  let cancelReservationUseCase: DeepMocked<CancelReservationUseCase>
  let reservationAccessTokenStore: DeepMocked<ReservationAccessTokenStore>
  let listCourtsQuery: DeepMocked<ListCourtsQuery>
  let listCourtReservationsUseCase: DeepMocked<ListCourtReservationsUseCase>
  let getCourtReservationQuery: DeepMocked<GetCourtReservationQuery>

  beforeAll(() => {
    reserveCourtUseCase = testController.moduleRef.get(ReserveCourtUseCase)
    cancelReservationUseCase = testController.moduleRef.get(
      CancelReservationUseCase,
    )
    reservationAccessTokenStore = testController.moduleRef.get(
      ReservationAccessTokenStore,
    )
    listCourtsQuery = testController.moduleRef.get(ListCourtsQuery)
    listCourtReservationsUseCase = testController.moduleRef.get(
      ListCourtReservationsUseCase,
    )
    getCourtReservationQuery = testController.moduleRef.get(
      GetCourtReservationQuery,
    )
  })

  describe('GET /court', () => {
    it('should answer OK with the courts from the query', async () => {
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
        .expect(HttpStatus.OK)

      expect(response.body).toEqual(courts)
    })
  })

  describe('GET /court/:courtUuid/reservation', () => {
    const courtUuid = newUuid<CourtUuid>()

    it('should answer with the reservations of the day from the use case', async () => {
      const reservations: ListCourtReservationsUseCaseResult[] = [
        {
          uuid: newUuid<ReservationUuid>(),
          startTime: Temporal.PlainDateTime.from('2027-03-15T10:00'),
          endTime: Temporal.PlainDateTime.from('2027-03-15T11:00'),
        },
      ]
      listCourtReservationsUseCase.execute.mockResolvedValue(reservations)

      const response = await request(testController.app.getHttpServer())
        .get(`/court/${courtUuid}/reservation`)
        .query({ day: '2027-03-15' })
        .expect(HttpStatus.OK)

      expect(
        listCourtReservationsUseCase.execute,
      ).toHaveBeenCalledExactlyOnceWith({
        uuid: courtUuid,
        day: '2027-03-15',
      })
      expect(response.body).toEqual(JSON.parse(JSON.stringify(reservations)))
    })

    it('should reject a query string that does not match the schema', async () => {
      await request(testController.app.getHttpServer())
        .get(`/court/${courtUuid}/reservation`)
        .query({ day: '15/03/2027' })
        .expect(HttpStatus.BAD_REQUEST)

      expect(listCourtReservationsUseCase.execute).not.toHaveBeenCalled()
    })

    it('should reject route parameters that do not match their schema', async () => {
      await request(testController.app.getHttpServer())
        .get('/court/not-a-uuid/reservation')
        .expect(HttpStatus.BAD_REQUEST)

      expect(listCourtReservationsUseCase.execute).not.toHaveBeenCalled()
    })
  })

  describe('GET /court/:courtUuid/reservation/:reservationUuid', () => {
    const courtUuid = newUuid<CourtUuid>()
    const reservationUuid = newUuid<ReservationUuid>()
    const reservationUrl = `/court/${courtUuid}/reservation/${reservationUuid}`
    const token = 'made-up-token'

    beforeEach(() => {
      reservationAccessTokenStore.verify.mockResolvedValue(true)
    })

    it('should answer with the reservation from the query to its customer', async () => {
      const reservation: GetCourtReservationQueryResult = {
        startTime: Temporal.PlainDateTime.from('2027-03-15T10:00'),
        endTime: Temporal.PlainDateTime.from('2027-03-15T11:00'),
        status: ReservationStatus.ACTIVE,
        payment: {
          amount: 2400,
          channel: PaymentChannel.ONLINE,
          status: PaymentStatus.COMPLETED,
        },
        customer: {
          fullName: 'Jane Example',
          email: 'jane@example.com',
          phoneNumber: '+34600000000',
        },
      }
      getCourtReservationQuery.execute.mockResolvedValue(reservation)

      const response = await request(testController.app.getHttpServer())
        .get(reservationUrl)
        .set(RESERVATION_TOKEN_HEADER, token)
        .expect(HttpStatus.OK)

      expect(getCourtReservationQuery.execute).toHaveBeenCalledExactlyOnceWith({
        courtUuid,
        reservationUuid,
      })
      expect(response.body).toEqual(JSON.parse(JSON.stringify(reservation)))
    })

    it('should answer not found when the query finds no reservation', async () => {
      getCourtReservationQuery.execute.mockResolvedValue(null)

      await request(testController.app.getHttpServer())
        .get(reservationUrl)
        .set(RESERVATION_TOKEN_HEADER, token)
        .expect(HttpStatus.NOT_FOUND)
    })

    it('should answer not found without querying when the request has no token', async () => {
      await request(testController.app.getHttpServer())
        .get(reservationUrl)
        .expect(HttpStatus.NOT_FOUND)

      expect(getCourtReservationQuery.execute).not.toHaveBeenCalled()
    })

    it('should reject route parameters that do not match their schema', async () => {
      await request(testController.app.getHttpServer())
        .get(`/court/not-a-uuid/reservation/${reservationUuid}`)
        .set(RESERVATION_TOKEN_HEADER, token)
        .expect(HttpStatus.BAD_REQUEST)

      expect(getCourtReservationQuery.execute).not.toHaveBeenCalled()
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
        .expect(HttpStatus.CREATED)

      expect(reserveCourtUseCase.execute).toHaveBeenCalledExactlyOnceWith({
        courtUuid,
        ...body,
      })
      expect(response.text).toBe(checkoutUrl)
    })

    it('should reject an invalid body', async () => {
      const body = {
        ...getReserveCourtBody(),
        startTime: undefined,
      }

      await request(testController.app.getHttpServer())
        .post(`/court/${courtUuid}/reservation`)
        .send(body)
        .expect(HttpStatus.BAD_REQUEST)

      expect(reserveCourtUseCase.execute).not.toHaveBeenCalled()
    })

    it('should reject an invalid court uuid in the URL', async () => {
      const body = getReserveCourtBody()

      await request(testController.app.getHttpServer())
        .post('/court/not-a-uuid/reservation')
        .send(body)
        .expect(HttpStatus.BAD_REQUEST)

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
        .expect(HttpStatus.NO_CONTENT)

      expect(cancelReservationUseCase.execute).toHaveBeenCalledExactlyOnceWith(
        courtUuid,
        reservationUuid,
        CancellationRequester.CUSTOMER,
      )
    })

    it('should answer not found without canceling when the request has no token', async () => {
      await request(testController.app.getHttpServer())
        .post(cancellationUrl)
        .expect(HttpStatus.NOT_FOUND)

      expect(cancelReservationUseCase.execute).not.toHaveBeenCalled()
    })

    it('should reject an invalid court uuid in the URL', async () => {
      await request(testController.app.getHttpServer())
        .post(`/court/not-a-uuid/reservation/${reservationUuid}/cancellation`)
        .set(RESERVATION_TOKEN_HEADER, token)
        .expect(HttpStatus.BAD_REQUEST)

      expect(cancelReservationUseCase.execute).not.toHaveBeenCalled()
    })
  })
})
