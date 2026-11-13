import { Module } from '@nestjs/common'
import { WebhookController } from './controller/webhook.controller.js'
import { ProcessPaymentSuccessService } from './service/process-payment-success.service.js'
import { RequestPaymentRefundService } from './service/request-payment-refund.service.js'
import { CreateCheckoutSessionService } from './service/create-checkout-session.service.js'

@Module({
  imports: [],
  controllers: [WebhookController],
  providers: [
    ProcessPaymentSuccessService,
    RequestPaymentRefundService,
    CreateCheckoutSessionService,
  ],
})
export class StripeModule {}
