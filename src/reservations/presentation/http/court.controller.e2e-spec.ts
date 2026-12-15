import { createMock } from '@golevelup/ts-vitest'
import { HttpStatus } from '@nestjs/common'
import request from 'supertest'
import {
  PaymentGateway,
  RefundCreationStatus,
} from '../../application/ports/payment.gateway.js'
import {
  getCheckoutId,
  getGatewayPaymentId,
  getGatewayRefundId,
} from '../../testing/payment.fixtures.js'
import { PaymentRepository } from '../../domain/payment/payment.repository.js'
import { PaymentStatus } from '../../domain/payment/payment-status.enum.js'
import { buildPayment } from '../../testing/builders/payment.builder.js'
import { testEnvironmentVariables } from '../../../../test/test-environment.js'

const LOCAL_TIME_ZONE = testEnvironmentVariables.LOCAL_TIME_ZONE
import { useTestApp } from '../../../../test/e2e/test-app.js'
import { useTestDatabase } from '../../../../test/integration/test-database.js'
import { ReservationStatus } from '../../domain/shared/reservation-status.enum.js'
import { CourtRepository } from '../../domain/court/court.repository.js'
import { getReserveCourtBody } from '../../testing/court-request.fixtures.js'
import { buildCourt } from '../../testing/builders/court.builder.js'
import { ReservationAccessTokenStore } from '../../application/ports/reservation-access-token.store.js'
import { RESERVATION_TOKEN_HEADER } from './reservation-access-token.guard.js'

describe('CourtController (e2e)', () => {
  const db = useTestDatabase()
  // Stripe is a boundary the project does not control: never called for real.
  const paymentGateway = createMock<PaymentGateway>()
  const testApp = useTestApp([
    {
      provide: PaymentGateway,
      useValue: paymentGateway,
    },
  ])

  beforeEach(() => {
    paymentGateway.createPayment.mockResolvedValue({
      checkoutId: getCheckoutId(),
      checkoutUrl: 'https://checkout.example.com/pay',
    })
  })

  describe('GET /court', () => {
    it('should list the stored courts', async () => {
      const court = buildCourt().build()
      await testApp.app.get(CourtRepository).save(court)

      const response = await request(testApp.app.getHttpServer())
        .get('/court')
        .expect(HttpStatus.OK)

      expect(response.body).toEqual([
        {
          uuid: court.uuid,
          name: court.name,
          sport: court.sport,
        },
      ])
    })
  })

  describe('GET /court/:courtUuid/reservation', () => {
    it('should list the reservations of the court on the given day', async () => {
      const court = buildCourt()
        .withReservation({
          day: '2027-03-15',
          start: '10:00',
          end: '11:00',
        })
        .build()
      await testApp.app.get(CourtRepository).save(court)
      const [reservation] = court.activeAndPendingReservations

      const response = await request(testApp.app.getHttpServer())
        .get(`/court/${court.uuid}/reservation`)
        .query({ day: '2027-03-15' })
        .expect(HttpStatus.OK)

      expect(response.body).toEqual([
        {
          uuid: reservation.uuid,
          startTime: JSON.parse(JSON.stringify(reservation.startTime.value)),
          endTime: JSON.parse(JSON.stringify(reservation.endTime.value)),
        },
      ])
    })
  })

  describe('GET /court/:courtUuid/reservation/:reservationUuid', () => {
    it('should show the reservation to its customer', async () => {
      const court = buildCourt()
        .withReservation({ status: ReservationStatus.ACTIVE })
        .build()
      await testApp.app.get(CourtRepository).save(court)
      const [reservation] = court.activeAndPendingReservations
      const payment = buildPayment({
        reservationUuid: reservation.uuid,
        status: PaymentStatus.COMPLETED,
      }).build()
      await testApp.app.get(PaymentRepository).save(payment)
      const token = await testApp.app
        .get(ReservationAccessTokenStore)
        .issue(reservation.uuid)

      const response = await request(testApp.app.getHttpServer())
        .get(`/court/${court.uuid}/reservation/${reservation.uuid}`)
        .set(RESERVATION_TOKEN_HEADER, token)
        .expect(HttpStatus.OK)

      expect(response.body).toEqual({
        startTime: JSON.parse(JSON.stringify(reservation.startTime.value)),
        endTime: JSON.parse(JSON.stringify(reservation.endTime.value)),
        status: ReservationStatus.ACTIVE,
        payment: {
          amount: payment.amount,
          channel: payment.channel,
          status: PaymentStatus.COMPLETED,
        },
        customer: {
          fullName: reservation.customer.fullName,
          email: reservation.customer.email.value,
          phoneNumber: reservation.customer.phoneNumber.value,
        },
      })
    })
  })

  describe('POST /court/:courtUuid/reservation', () => {
    it('should reserve the court', async () => {
      // The built court is open every day, so any day works.
      const DAY = '2026-11-16'

      const court = buildCourt().build()
      await testApp.app.get(CourtRepository).save(court)
      const body = getReserveCourtBody({
        startTime: `${DAY}T10:00`,
        endTime: `${DAY}T11:00`,
      })

      await request(testApp.app.getHttpServer())
        .post(`/court/${court.uuid}/reservation`)
        .send(body)
        .expect(HttpStatus.CREATED)

      const reservation = await db.query.reservation.findFirst({
        where: { courtUuid: court.uuid },
        with: { customer: true },
      })
      expect(reservation).toMatchObject({
        startTime: `${DAY} 10:00:00`,
        endTime: `${DAY} 11:00:00`,
        status: ReservationStatus.PENDING,
        customer: body.customer,
      })
    })
  })

  describe('POST /court/:courtUuid/reservation/:reservationUuid/cancellation', () => {
    it('should cancel the reservation and refund its payment', async () => {
      const day = Temporal.Now.plainDateISO(LOCAL_TIME_ZONE)
        .add({ days: 7 })
        .toString()
      const court = buildCourt()
        .withReservation({
          day,
          status: ReservationStatus.ACTIVE,
        })
        .build()
      await testApp.app.get(CourtRepository).save(court)
      const [reservation] = court.activeAndPendingReservations
      await testApp.app.get(PaymentRepository).save(
        buildPayment({
          reservationUuid: reservation.uuid,
          status: PaymentStatus.COMPLETED,
          gatewayPaymentId: getGatewayPaymentId(),
        }).build(),
      )
      const token = await testApp.app
        .get(ReservationAccessTokenStore)
        .issue(reservation.uuid)
      const refundId = getGatewayRefundId()
      paymentGateway.createRefund.mockResolvedValue({
        refundId,
        status: RefundCreationStatus.SUCCESS,
      })

      await request(testApp.app.getHttpServer())
        .post(
          `/court/${court.uuid}/reservation/${reservation.uuid}/cancellation`,
        )
        .set(RESERVATION_TOKEN_HEADER, token)
        .expect(HttpStatus.NO_CONTENT)

      const storedReservation = await db.query.reservation.findFirst({
        where: { uuid: reservation.uuid },
      })
      expect(storedReservation).toMatchObject({ status: ReservationStatus.CANCELED })
      const storedPayment = await testApp.app
        .get(PaymentRepository)
        .findByReservationUuid(reservation.uuid)
      expect(storedPayment).toMatchObject({
        status: PaymentStatus.REFUND_CONFIRMED,
        gatewayRefundId: refundId,
      })
    })
  })
})
