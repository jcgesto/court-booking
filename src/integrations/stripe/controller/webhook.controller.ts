import { Controller, Get, Post } from '@nestjs/common'
import { ProcessPaymentSuccessService } from '../service/process-payment-success.service.js'

@Controller('stripe/webhook')
export class WebhookController {
  constructor(
    private readonly processPaymentSuccessService: ProcessPaymentSuccessService,
  ) {}

  @Get()
  getHello(): string {
    return 'Hello, Stripe Webhook!'
  }

  @Post()
  handleWebhook(): string {
    this.processPaymentSuccessService.execute()

    return 'Webhook received!'
  }
}
