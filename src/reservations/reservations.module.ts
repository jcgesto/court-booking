import { ReserveCourtAtDeskUseCase } from './application/use-cases/reserve-court-at-desk.use-case.js'
import { Module } from '@nestjs/common'
import { CreateEmptyCourtUseCase } from './application/use-cases/create-empty-court.use-case.js'
import { CourtRepository } from './domain/court/court.repository.js'
import { ReserveCourtUseCase } from './application/use-cases/reserve-court.use-case.js'
import { AdminCourtController } from './presentation/http/admin-court.controller.js'
import { ClubController } from './presentation/http/club.controller.js'
import { CourtController } from './presentation/http/court.controller.js'
import { DrizzleCourtRepository } from './infrastructure/persistence/drizzle-court.repository.js'
import { PaymentGateway } from './application/ports/payment.gateway.js'
import { StripePaymentGateway } from './infrastructure/stripe-payment.gateway.js'
import { ReservationExpirationUseCase } from './application/use-cases/reservation-expiration.use-case.js'
import { ExpiredReservationsQuery } from './application/ports/expired-reservations.query.js'
import { DrizzleExpiredReservationsQuery } from './infrastructure/persistence/drizzle-expired-reservations.query.js'
import { ReservationExpirationJob } from './presentation/schedule/reservation-expiration.job.js'
import { HandlePaymentCompletedUseCase } from './application/use-cases/handle-payment-completed.use-case.js'
import { StripeWebhookController } from './presentation/http/stripe-webhook.controller.js'
import { CancelReservationUseCase } from './application/use-cases/cancel-reservation.use-case.js'
import { PaymentRepository } from './domain/payment/payment.repository.js'
import { DrizzlePaymentRepository } from './infrastructure/persistence/drizzle-payment.repository.js'
import { HandleRefundUpdatedUseCase } from './application/use-cases/handle-refund-updated.use-case.js'
import { ReservationAccessTokenStore } from './application/ports/reservation-access-token.store.js'
import { DrizzleReservationAccessTokenStore } from './infrastructure/persistence/drizzle-reservation-access-token.store.js'
import { CustomerNotificationGateway } from './application/ports/customer-notification.gateway.js'
import { MailCustomerNotificationGateway } from './infrastructure/email/mail-customer-notification.gateway.js'
import { ListCourtsQuery } from './application/ports/list-courts.query.js'
import { DrizzleListCourtsQuery } from './infrastructure/persistence/drizzle-list-courts.query.js'
import { ListCourtReservationsQuery } from './application/ports/list-court-reservations.query.js'
import { DrizzleListCourtReservationsQuery } from './infrastructure/persistence/drizzle-list-court-reservations.query.js'
import { GetCourtReservationQuery } from './application/ports/get-court-reservation.query.js'
import { DrizzleGetCourtReservationQuery } from './infrastructure/persistence/drizzle-get-court-reservation.query.js'
import { ListCourtReservationsUseCase } from './application/use-cases/list-court-reservations.use-case.js'
import { GetClubSettingsQuery } from './application/ports/get-club-settings.query.js'
import { EnvironmentGetClubSettingsQuery } from './infrastructure/environment-get-club-settings.query.js'
import { GetClubDetailsQuery } from './application/ports/get-club-details.query.js'
import { EnvironmentGetClubDetailsQuery } from './infrastructure/environment-get-club-details.query.js'

@Module({
  imports: [],
  controllers: [
    AdminCourtController,
    ClubController,
    CourtController,
    StripeWebhookController,
  ],
  providers: [
    {
      provide: CourtRepository,
      useClass: DrizzleCourtRepository,
    },
    {
      provide: PaymentRepository,
      useClass: DrizzlePaymentRepository,
    },
    {
      provide: PaymentGateway,
      useClass: StripePaymentGateway,
    },
    {
      provide: CustomerNotificationGateway,
      useClass: MailCustomerNotificationGateway,
    },
    {
      provide: ReservationAccessTokenStore,
      useClass: DrizzleReservationAccessTokenStore,
    },
    {
      provide: ExpiredReservationsQuery,
      useClass: DrizzleExpiredReservationsQuery,
    },
    {
      provide: ListCourtsQuery,
      useClass: DrizzleListCourtsQuery,
    },
    {
      provide: ListCourtReservationsQuery,
      useClass: DrizzleListCourtReservationsQuery,
    },
    {
      provide: GetCourtReservationQuery,
      useClass: DrizzleGetCourtReservationQuery,
    },
    {
      provide: GetClubSettingsQuery,
      useClass: EnvironmentGetClubSettingsQuery,
    },
    {
      provide: GetClubDetailsQuery,
      useClass: EnvironmentGetClubDetailsQuery,
    },
    CreateEmptyCourtUseCase,
    ReserveCourtUseCase,
    ReserveCourtAtDeskUseCase,
    ReservationExpirationUseCase,
    ReservationExpirationJob,
    HandlePaymentCompletedUseCase,
    CancelReservationUseCase,
    HandleRefundUpdatedUseCase,
    ListCourtReservationsUseCase,
  ],
})
export class ReservationsModule {}
