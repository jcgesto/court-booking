import {
  BadRequestException,
  Controller,
  HttpCode,
  Post,
  type RawBodyRequest,
  Req,
  Headers,
} from '@nestjs/common'
import { PaymentGatewayPort } from '../../application/ports/payment-gateway.port.js'
import { HandlePaymentCompletedUseCase } from '../../application/use-cases/handle-payment-completed.use-case.js'
import { InboundPaymentEventType } from '../../application/ports/inbound-payment-event.js'

@Controller('stripe/webhook')
export class StripeWebhookController {
  constructor(
    private readonly paymentGatewayPort: PaymentGatewayPort,
    private readonly handlePaymentCompletedUseCase: HandlePaymentCompletedUseCase,
  ) {}

  @Post()
  @HttpCode(200)
  async handleWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('stripe-signature') signature: string | undefined,
  ): Promise<void> {
    if (!signature) {
      throw new BadRequestException('Missing stripe-signature header')
    }
    if (!req.rawBody) {
      throw new Error('Raw body not available: is rawBody enabled?')
    }

    const event = this.paymentGatewayPort.parseIncomingWebhookEvent(
      req.rawBody,
      signature,
    )

    if (event.action === InboundPaymentEventType.PAYMENT_COMPLETE) {
      await this.handlePaymentCompletedUseCase.execute(event.reservationUuid)
    }

    return
  }
}
