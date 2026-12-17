import { HttpStatus } from '@nestjs/common'
import { createMock } from '@golevelup/ts-vitest'
import request from 'supertest'
import { useTestApp } from '../../../../test/e2e/test-app.js'
import { useTestDatabase } from '../../../../test/integration/test-database.js'
import { testEnvironmentVariables } from '../../../../test/test-environment.js'
import {
  PaymentGateway,
  RefundCreationStatus,
} from '../../application/ports/payment.gateway.js'
import { CourtRepository } from '../../domain/court/court.repository.js'
import { PaymentStatus } from '../../domain/payment/payment-status.enum.js'
import { PaymentRepository } from '../../domain/payment/payment.repository.js'
import { PaymentChannel } from '../../domain/shared/payment-channel.enum.js'
import { ReservationStatus } from '../../domain/shared/reservation-status.enum.js'
import { buildCourt } from '../../testing/builders/court.builder.js'
import { buildPayment } from '../../testing/builders/payment.builder.js'
import { getCreateCourtBody, getReserveCourtBody } from '../../testing/court-request.fixtures.js'
import {
  getGatewayPaymentId,
  getGatewayRefundId,
} from '../../testing/payment.fixtures.js'

const LOCAL_TIME_ZONE = testEnvironmentVariables.LOCAL_TIME_ZONE

describe('AdminCourtController (e2e)', () => {
  const db = useTestDatabase()
  // Stripe is a boundary the project does not control: never called for real.
  const paymentGateway = createMock<PaymentGateway>()
  const testApp = useTestApp([
    {
      provide: PaymentGateway,
      useValue: paymentGateway,
    },
  ])

  describe('POST /admin/court', () => {
    it('should create a court', async () => {
      const body = getCreateCourtBody()

      await request(testApp.app.getHttpServer())
        .post('/admin/court')
        .send(body)
        .expect(HttpStatus.CREATED)

      const court = await db.query.court.findFirst({
        where: { name: body.name },
      })
      expect(court).toMatchObject(body)
    })
  })

  describe('POST /admin/court/:courtUuid/reservation', () => {
    it('should reserve the court at the desk', async () => {
      const court = buildCourt().build()
      await testApp.app.get(CourtRepository).save(court)
      const body = {
        ...getReserveCourtBody(),
        amountInCents: 1500,
      }

      const response = await request(testApp.app.getHttpServer())
        .post(`/admin/court/${court.uuid}/reservation`)
        .send(body)
        .expect(HttpStatus.CREATED)

      const { reservationUuid } = response.body
      const storedReservation = await db.query.reservation.findFirst({
        where: { uuid: reservationUuid },
      })
      expect(storedReservation).toMatchObject({
        status: ReservationStatus.ACTIVE,
        expiresAt: null,
      })
      const storedPayment = await db.query.payment.findFirst({
        where: { reservationUuid },
      })
      expect(storedPayment).toMatchObject({
        amount: 1500,
        channel: PaymentChannel.DESK,
        status: PaymentStatus.COMPLETED,
        gatewayPaymentId: null,
      })
      expect(paymentGateway.createPayment).not.toHaveBeenCalled()
    })
  })

  describe('POST /admin/court/:courtUuid/reservation/:reservationUuid/cancellation', () => {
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
      const paymentRepository = testApp.app.get(PaymentRepository)
      await paymentRepository.save(
        buildPayment({
          reservationUuid: reservation.uuid,
          status: PaymentStatus.COMPLETED,
          gatewayPaymentId: getGatewayPaymentId(),
        }).build(),
      )
      const refundId = getGatewayRefundId()
      paymentGateway.createRefund.mockResolvedValue({
        refundId,
        status: RefundCreationStatus.SUCCESS,
      })

      await request(testApp.app.getHttpServer())
        .post(
          `/admin/court/${court.uuid}/reservation/${reservation.uuid}/cancellation`,
        )
        .expect(HttpStatus.NO_CONTENT)

      const storedReservation = await db.query.reservation.findFirst({
        where: { uuid: reservation.uuid },
      })
      expect(storedReservation).toMatchObject({ status: ReservationStatus.CANCELED })
      const storedPayment = await paymentRepository.findByReservationUuid(reservation.uuid)
      expect(storedPayment).toMatchObject({
        status: PaymentStatus.REFUND_CONFIRMED,
        gatewayRefundId: refundId,
      })
    })
  })
})
