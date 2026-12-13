import { HttpStatus } from '@nestjs/common'
import { faker } from '@faker-js/faker'
import type { DeepMocked } from '@golevelup/ts-vitest'
import request from 'supertest'
import { useTestController } from '../../../../test/controller/test-controller.js'
import { StripeWebhookController } from './stripe-webhook.controller.js'
import { PaymentGateway } from '../../application/ports/payment.gateway.js'
import { HandlePaymentCompletedUseCase } from '../../application/use-cases/handle-payment-completed.use-case.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import type { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { InboundPaymentEventType } from '../../application/ports/inbound-payment-event.type.js'
import { ReservationNotFoundError } from '../../domain/court/reservation-not-found.error.js'
import { getGatewayPaymentId } from '../../testing/payment.fixtures.js'

describe('StripeWebhookController', () => {
  const testController = useTestController(StripeWebhookController)
  let paymentGateway: DeepMocked<PaymentGateway>
  let handlePaymentCompletedUseCase: DeepMocked<HandlePaymentCompletedUseCase>

  beforeAll(() => {
    paymentGateway = testController.moduleRef.get(PaymentGateway)
    handlePaymentCompletedUseCase = testController.moduleRef.get(
      HandlePaymentCompletedUseCase,
    )
  })

  describe('POST /stripe/webhook', () => {
    const body = JSON.stringify({ id: `evt_${faker.string.alphanumeric(24)}` })

    const postWebhook = (signature?: string) => {
      const req = request(testController.app.getHttpServer())
        .post('/stripe/webhook')
        .set('content-type', 'application/json')

      return signature
        ? req.set('stripe-signature', signature).send(body)
        : req.send(body)
    }

    it('should handle the completed payment of the reservation in the event', async () => {
      const signature = faker.string.alphanumeric(64)
      const reservationUuid = newUuid<ReservationUuid>()
      const gatewayPaymentId = getGatewayPaymentId()
      paymentGateway.parseIncomingWebhookEvent.mockResolvedValue({
        action: InboundPaymentEventType.PAYMENT_COMPLETE,
        reservationUuid,
        gatewayPaymentId,
      })

      await postWebhook(signature).expect(HttpStatus.OK)

      expect(
        paymentGateway.parseIncomingWebhookEvent,
      ).toHaveBeenCalledExactlyOnceWith(Buffer.from(body), signature)
      expect(
        handlePaymentCompletedUseCase.execute,
      ).toHaveBeenCalledExactlyOnceWith(reservationUuid, gatewayPaymentId)
    })

    it(`should answer ${HttpStatus.OK} without handling anything for an ignored event`, async () => {
      paymentGateway.parseIncomingWebhookEvent.mockResolvedValue({
        action: InboundPaymentEventType.IGNORE,
      })

      await postWebhook(faker.string.alphanumeric(64)).expect(HttpStatus.OK)

      expect(handlePaymentCompletedUseCase.execute).not.toHaveBeenCalled()
    })

    it(`should answer ${HttpStatus.BAD_REQUEST} without parsing the event when the stripe-signature header is missing`, async () => {
      await postWebhook().expect(HttpStatus.BAD_REQUEST)

      expect(paymentGateway.parseIncomingWebhookEvent).not.toHaveBeenCalled()
      expect(handlePaymentCompletedUseCase.execute).not.toHaveBeenCalled()
    })

    it(`should answer ${HttpStatus.INTERNAL_SERVER_ERROR}, so Stripe sends the event again, when handling the completed payment fails`, async () => {
      paymentGateway.parseIncomingWebhookEvent.mockResolvedValue({
        action: InboundPaymentEventType.PAYMENT_COMPLETE,
        reservationUuid: newUuid<ReservationUuid>(),
        gatewayPaymentId: getGatewayPaymentId(),
      })
      handlePaymentCompletedUseCase.execute.mockImplementation(() => {
        throw new Error('Saving failed')
      })

      await postWebhook(faker.string.alphanumeric(64)).expect(
        HttpStatus.INTERNAL_SERVER_ERROR,
      )
    })

    it(`should answer ${HttpStatus.OK}, so Stripe does not send the event again, when the completed payment can never be applied`, async () => {
      paymentGateway.parseIncomingWebhookEvent.mockResolvedValue({
        action: InboundPaymentEventType.PAYMENT_COMPLETE,
        reservationUuid: newUuid<ReservationUuid>(),
        gatewayPaymentId: getGatewayPaymentId(),
      })
      handlePaymentCompletedUseCase.execute.mockImplementation(() => {
        throw new ReservationNotFoundError()
      })

      await postWebhook(faker.string.alphanumeric(64)).expect(HttpStatus.OK)
    })
  })
})
