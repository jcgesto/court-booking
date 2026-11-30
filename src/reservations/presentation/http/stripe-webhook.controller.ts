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
import { PaymentGateway } from '../../application/ports/payment.gateway.js'
import { HandlePaymentCompletedUseCase } from '../../application/use-cases/handle-payment-completed.use-case.js'
import { InboundPaymentEventType } from '../../application/ports/inbound-payment-event.type.js'
import { DomainError } from '../../../shared/domain/domain.error.js'
import { HandleRefundCreatedUseCase } from '../../application/use-cases/handle-refund-created.use-case.js'

const SIGNATURE_HEADER_KEY = 'stripe-signature'

@Controller('stripe/webhook')
export class StripeWebhookController {
  private readonly logger = new Logger(StripeWebhookController.name)

  constructor(
    private readonly paymentGateway: PaymentGateway,
    private readonly handlePaymentCompletedUseCase: HandlePaymentCompletedUseCase,
    private readonly handleRefundCreatedUseCase: HandleRefundCreatedUseCase,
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

    const event = this.paymentGateway.parseIncomingWebhookEvent(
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

    if (event.action === InboundPaymentEventType.REFUND_CREATED) {
      const { gatewayPaymentId, status, refundId } = event

      try {
        await this.handleRefundCreatedUseCase.execute(
          gatewayPaymentId,
          refundId,
          status,
        )
      } catch (error) {
        if (!(error instanceof DomainError)) {
          throw error
        }

        this.logger.error('Error processing incoming Stripe webhook', {
          error, // TODO: toLoggableError
          gatewayPaymentId,
          refundId,
        })
      }
    }

    return
  }
}
