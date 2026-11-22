import { Module } from '@nestjs/common'
import { CreateEmptyCourtUseCase } from './application/use-cases/create-empty-court.use-case.js'
import { CourtRepository } from './domain/court/court.repository.js'
import { ReserveCourtUseCase } from './application/use-cases/reserve-court.use-case.js'
import { AdminCourtController } from './presentation/http/admin-court.controller.js'
import { CourtController } from './presentation/http/court.controller.js'
import { DrizzleCourtRepository } from './infrastructure/persistence/drizzle-court.repository.js'
import { PaymentGatewayPort } from './application/ports/payment-gateway.port.js'
import { StripePaymentGatewayAdapter } from './infrastructure/stripe-payment-gateway.adapter.js'

@Module({
  imports: [],
  controllers: [AdminCourtController, CourtController],
  providers: [
    { provide: CourtRepository, useClass: DrizzleCourtRepository },
    { provide: PaymentGatewayPort, useClass: StripePaymentGatewayAdapter },
    CreateEmptyCourtUseCase,
    ReserveCourtUseCase,
  ],
})
export class ReservationsModule {}
