import { faker } from '@faker-js/faker'
import { createMock, type DeepMocked } from '@golevelup/ts-vitest'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import type { App } from 'supertest/types.js'
import { StripeWebhookController } from './stripe-webhook.controller.js'
import { configureApp } from '../../../app.setup.js'
import { PaymentGatewayPort } from '../../application/ports/payment-gateway.port.js'
import { HandlePaymentCompletedUseCase } from '../../application/use-cases/handle-payment-completed.use-case.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import type { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { InboundPaymentEventType } from '../../application/ports/inbound-payment-event.js'
import { ReservationNotFoundError } from '../../domain/court/reservation-not-found.error.js'
import { getGatewayPaymentId } from '../../testing/payment.fixtures.js'

describe('StripeWebhookController', () => {
  let app: INestApplication<App>
  let paymentGatewayPort: DeepMocked<PaymentGatewayPort>
  let handlePaymentCompletedUseCase: DeepMocked<HandlePaymentCompletedUseCase>

  beforeAll(async () => {
    // useMocker replaces every dependency of the controller with a mock.
    const moduleRef = await Test.createTestingModule({
      controllers: [StripeWebhookController],
    })
      .useMocker(() => createMock())
      .compile()

    paymentGatewayPort = moduleRef.get(PaymentGatewayPort)
    handlePaymentCompletedUseCase = moduleRef.get(HandlePaymentCompletedUseCase)

    // The same option as main.ts: the signature is verified over the raw body.
    app = moduleRef.createNestApplication({ rawBody: true })
    configureApp(app)
    await app.init()
  })

  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterAll(async () => {
    await app.close()
  })

  describe('POST /stripe/webhook', () => {
    const body = JSON.stringify({ id: `evt_${faker.string.alphanumeric(24)}` })

    const postWebhook = (signature?: string) => {
      const req = request(app.getHttpServer())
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
      paymentGatewayPort.parseIncomingWebhookEvent.mockReturnValue({
        action: InboundPaymentEventType.PAYMENT_COMPLETE,
        reservationUuid,
        gatewayPaymentId,
      })

      await postWebhook(signature).expect(200)

      expect(
        paymentGatewayPort.parseIncomingWebhookEvent,
      ).toHaveBeenCalledExactlyOnceWith(Buffer.from(body), signature)
      expect(
        handlePaymentCompletedUseCase.execute,
      ).toHaveBeenCalledExactlyOnceWith(reservationUuid, gatewayPaymentId)
    })

    it('should answer 200 without handling anything for an ignored event', async () => {
      paymentGatewayPort.parseIncomingWebhookEvent.mockReturnValue({
        action: InboundPaymentEventType.IGNORE,
      })

      await postWebhook(faker.string.alphanumeric(64)).expect(200)

      expect(handlePaymentCompletedUseCase.execute).not.toHaveBeenCalled()
    })

    it('should answer 400 without parsing the event when the stripe-signature header is missing', async () => {
      await postWebhook().expect(400)

      expect(
        paymentGatewayPort.parseIncomingWebhookEvent,
      ).not.toHaveBeenCalled()
      expect(handlePaymentCompletedUseCase.execute).not.toHaveBeenCalled()
    })

    it('should answer 500, so Stripe sends the event again, when handling the completed payment fails', async () => {
      paymentGatewayPort.parseIncomingWebhookEvent.mockReturnValue({
        action: InboundPaymentEventType.PAYMENT_COMPLETE,
        reservationUuid: newUuid<ReservationUuid>(),
        gatewayPaymentId: getGatewayPaymentId(),
      })
      handlePaymentCompletedUseCase.execute.mockImplementation(() => {
        throw new Error('Saving failed')
      })

      await postWebhook(faker.string.alphanumeric(64)).expect(500)
    })

    it('should answer 200, so Stripe does not send the event again, when the completed payment can never be applied', async () => {
      paymentGatewayPort.parseIncomingWebhookEvent.mockReturnValue({
        action: InboundPaymentEventType.PAYMENT_COMPLETE,
        reservationUuid: newUuid<ReservationUuid>(),
        gatewayPaymentId: getGatewayPaymentId(),
      })
      handlePaymentCompletedUseCase.execute.mockImplementation(() => {
        throw new ReservationNotFoundError()
      })

      await postWebhook(faker.string.alphanumeric(64)).expect(200)
    })
  })
})
