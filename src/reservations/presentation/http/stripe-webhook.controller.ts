import {
  BadRequestException,
  Controller,
  HttpCode,
  Post,
  type RawBodyRequest,
  Req,
  Headers,
  Logger,
} from '@nestjs/common'
import { PaymentGatewayPort } from '../../application/ports/payment-gateway.port.js'
import { HandlePaymentCompletedUseCase } from '../../application/use-cases/handle-payment-completed.use-case.js'
import { InboundPaymentEventType } from '../../application/ports/inbound-payment-event.js'
import { DomainError } from '../../../shared/domain/domain.error.js'

const SIGNATURE_HEADER_KEY = 'stripe-signature'

@Controller('stripe/webhook')
export class StripeWebhookController {
  private readonly logger = new Logger(StripeWebhookController.name)

  constructor(
    private readonly paymentGatewayPort: PaymentGatewayPort,
    private readonly handlePaymentCompletedUseCase: HandlePaymentCompletedUseCase,
  ) {}

  @Post()
  @HttpCode(200)
  async handleWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers(SIGNATURE_HEADER_KEY) signature: string | undefined,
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
      const { reservationUuid, gatewayPaymentId } = event

      try {
        await this.handlePaymentCompletedUseCase.execute(
          reservationUuid,
          gatewayPaymentId,
        )
      } catch (error) {
        if (!(error instanceof DomainError)) {
          throw error
        }

        this.logger.error('Error processing incoming Stripe webhook', {
          error, // TODO: toLoggableError
          reservationUuid,
        })
      }
    }

    return
  }
}
