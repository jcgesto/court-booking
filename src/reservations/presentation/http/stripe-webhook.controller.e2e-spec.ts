import { InMemoryMailTransport, MailTransport } from '@nestjs/mail'
import { HttpStatus } from '@nestjs/common'
import request from 'supertest'
import { useTestApp } from '../../../../test/e2e/test-app.js'
import { useTestDatabase } from '../../../../test/integration/test-database.js'
import { CourtRepository } from '../../domain/court/court.repository.js'
import { PaymentStatus } from '../../domain/payment/payment-status.enum.js'
import { PaymentRepository } from '../../domain/payment/payment.repository.js'
import { ReservationStatus } from '../../domain/shared/reservation-status.enum.js'
import { buildCourt } from '../../testing/builders/court.builder.js'
import { buildPayment } from '../../testing/builders/payment.builder.js'
import { getGatewayPaymentId } from '../../testing/payment.fixtures.js'
import {
  getPaidCheckoutSessionEventPayload,
  signStripeWebhook,
} from '../../testing/stripe-webhook.fixtures.js'

// Stripe is not called: the event is signed locally with the test webhook secret.
describe('StripeWebhookController (e2e)', () => {
  const db = useTestDatabase()
  const testApp = useTestApp()

  describe('POST /stripe/webhook', () => {
    it('should activate the reservation of a paid checkout session and email its confirmation to the customer', async () => {
      const court = buildCourt().withReservation().build()
      const [reservation] = court.activeAndPendingReservations
      await testApp.app.get(CourtRepository).save(court)
      const paymentRepository = testApp.app.get(PaymentRepository)
      await paymentRepository.save(
        buildPayment({ reservationUuid: reservation.uuid }).build(),
      )
      const gatewayPaymentId = getGatewayPaymentId()
      const payload = getPaidCheckoutSessionEventPayload(
        reservation.uuid,
        gatewayPaymentId,
      )

      await request(testApp.app.getHttpServer())
        .post('/stripe/webhook')
        .set('content-type', 'application/json')
        .set('stripe-signature', signStripeWebhook(payload))
        .send(payload)
        .expect(HttpStatus.OK)

      const saved = await db.query.reservation.findFirst({
        where: { uuid: reservation.uuid },
      })
      expect(saved).toMatchObject({ status: ReservationStatus.ACTIVE })
      const storedPayment = await paymentRepository.findByReservationUuid(reservation.uuid)
      expect(storedPayment).toMatchObject({
        status: PaymentStatus.COMPLETED,
        gatewayPaymentId,
      })
      testApp.app
        .get<InMemoryMailTransport>(MailTransport)
        .assertSent({ to: reservation.customer.email.value })
    })
  })
})
