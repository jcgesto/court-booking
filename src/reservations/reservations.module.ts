import { Module } from '@nestjs/common'
import { CreateEmptyCourtUseCase } from './application/use-cases/create-empty-court.use-case.js'
import { CourtRepository } from './domain/court/court.repository.js'
import { ReserveCourtUseCase } from './application/use-cases/reserve-court.use-case.js'
import { AdminCourtController } from './presentation/http/admin-court.controller.js'
import { CourtController } from './presentation/http/court.controller.js'
import { DrizzleCourtRepository } from './infrastructure/persistence/drizzle-court.repository.js'
import { PaymentGatewayPort } from './application/ports/payment-gateway.port.js'
import { StripePaymentGatewayAdapter } from './infrastructure/stripe-payment-gateway.adapter.js'
import { ReservationExpirationUseCase } from './application/use-cases/reservation-expiration.use-case.js'
import { GetExpiredReservationsPort } from './application/ports/get-expired-reservations.port.js'
import { DrizzleGetExpiredReservationsAdapter } from './infrastructure/persistence/drizzle-get-expired-reservations.adapter.js'
import { ReservationExpirationJob } from './presentation/schedule/reservation-expiration.job.js'
import { HandlePaymentCompletedUseCase } from './application/use-cases/handle-payment-completed.use-case.js'
import { StripeWebhookController } from './presentation/http/stripe-webhook.controller.js'
import { CancelReservationUseCase } from './application/use-cases/cancel-reservation.use-case.js'

@Module({
  imports: [],
  controllers: [AdminCourtController, CourtController, StripeWebhookController],
  providers: [
    { provide: CourtRepository, useClass: DrizzleCourtRepository },
    { provide: PaymentGatewayPort, useClass: StripePaymentGatewayAdapter },
    {
      provide: GetExpiredReservationsPort,
      useClass: DrizzleGetExpiredReservationsAdapter,
    },
    CreateEmptyCourtUseCase,
    ReserveCourtUseCase,
    ReservationExpirationUseCase,
    ReservationExpirationJob,
    HandlePaymentCompletedUseCase,
    CancelReservationUseCase,
  ],
})
export class ReservationsModule {}
