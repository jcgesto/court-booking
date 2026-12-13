import {
  BadRequestException,
  Controller,
  HttpCode,
  HttpStatus,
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
import { HandleRefundUpdatedUseCase } from '../../application/use-cases/handle-refund-updated.use-case.js'

const SIGNATURE_HEADER_KEY = 'stripe-signature'

@Controller('stripe/webhook')
export class StripeWebhookController {
  private readonly logger = new Logger(StripeWebhookController.name)

  constructor(
    private readonly paymentGateway: PaymentGateway,
    private readonly handlePaymentCompletedUseCase: HandlePaymentCompletedUseCase,
    private readonly handleRefundUpdatedUseCase: HandleRefundUpdatedUseCase,
  ) {}

  @Post()
  @HttpCode(HttpStatus.OK)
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

    const event = await this.paymentGateway.parseIncomingWebhookEvent(
      req.rawBody,
      signature,
    )

    if (event.action === InboundPaymentEventType.PAYMENT_COMPLETE) {
      const {
        reservationUuid,
        gatewayPaymentId,
      } = event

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
          error,
          ...event,
        })
      }
    }

    if (event.action === InboundPaymentEventType.REFUND_UPDATED) {
      const {
        gatewayPaymentId,
        refundId,
      } = event

      try {
        await this.handleRefundUpdatedUseCase.execute(
          gatewayPaymentId,
          refundId,
        )
      } catch (error) {
        if (!(error instanceof DomainError)) {
          throw error
        }

        this.logger.error('Error processing incoming Stripe webhook', {
          error,
          ...event,
        })
      }
    }

    return
  }
}
