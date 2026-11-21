import { Controller, Post } from '@nestjs/common'
import { PaymentGatewayPort } from '../../application/ports/payment-gateway.port.js'

@Controller('stripe/webhook')
export class WebhookController {
  constructor(private readonly paymentGatewayPort: PaymentGatewayPort) {}

  @Post()
  handleWebhook(): void {
    this.paymentGatewayPort.completePayment()

    return
  }
}
