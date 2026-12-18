import { Injectable, Logger } from '@nestjs/common'
import { CourtRepository } from '../../domain/court/court.repository.js'
import { Customer } from '../../domain/customer/customer.entity.js'
import { Email } from '../../domain/customer/email.value-object.js'
import { PhoneNumber } from '../../domain/customer/phone-number.value-object.js'
import { Payment } from '../../domain/payment/payment.entity.js'
import { PaymentRepository } from '../../domain/payment/payment.repository.js'
import type { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { PaymentChannel } from '../../domain/shared/payment-channel.enum.js'
import { SlotDuration } from '../../domain/shared/slot-duration.value-object.js'
import { ReservationDate } from '../../domain/shared/reservation-date.value-object.js'
import { ReservationRange } from '../../domain/shared/reservation-range.value-object.js'
import { LockManager } from '../../../shared/application/lock.manager.js'
import { CourtNotFoundError } from '../errors/court-not-found.error.js'
import { courtLockKey } from '../reservations.lock-key.js'
import { ReservationAccessTokenStore } from '../ports/reservation-access-token.store.js'
import { CustomerNotificationGateway } from '../ports/customer-notification.gateway.js'
import {
  createReservationConfirmedMessage,
  type ReservationConfirmedMessage,
} from '../ports/reservation-confirmed-message.type.js'
import { GetClubSettingsQuery } from '../ports/get-club-settings.query.js'
import { CancellationRequester } from './cancellation-requester.enum.js'
import type { ReserveCourtInput } from './reserve-court.use-case.js'

export interface ReserveCourtAtDeskInput extends ReserveCourtInput {
  /** What the customer pays at the desk. The court's price when left out; 0 is free. */
  amountInCents?: number
}

/** Reserves a court for a customer who pays at the club's desk: no hold and no payment gateway. */
@Injectable()
export class ReserveCourtAtDeskUseCase {
  private readonly logger = new Logger(ReserveCourtAtDeskUseCase.name)

  constructor(
    private readonly courtRepository: CourtRepository,
    private readonly paymentRepository: PaymentRepository,
    private readonly lockManager: LockManager,
    private readonly reservationAccessTokenStore: ReservationAccessTokenStore,
    private readonly customerNotificationGateway: CustomerNotificationGateway,
    private readonly getClubSettingsQuery: GetClubSettingsQuery,
  ) {}

  async execute(input: ReserveCourtAtDeskInput): Promise<ReservationUuid> {
    const { customer: inputCustomer } = input

    const customer = Customer.create(
      inputCustomer.fullName,
      Email.create(inputCustomer.email),
      PhoneNumber.create(inputCustomer.phoneNumber),
    )

    const reservationRange = ReservationRange.create(
      ReservationDate.create(input.startTime),
      ReservationDate.create(input.endTime),
    )

    const {
      cancellationDeadlineInHours,
      slotDurationInMinutes,
    } = await this.getClubSettingsQuery.execute()
    const slotDuration = SlotDuration.create(slotDurationInMinutes)

    const {
      reservationUuid,
      confirmation,
    } = await this.lockManager.withLock(
      courtLockKey(input.courtUuid),
      async () => {
        const court = await this.courtRepository.findByUuid(input.courtUuid)

        if (!court) {
          throw new CourtNotFoundError()
        }

        const courtReservation = court.reserveCourt(
          customer,
          reservationRange,
          PaymentChannel.DESK,
          slotDuration,
        )
        await this.courtRepository.save(court)

        const payment = Payment.create(
          courtReservation.reservation.uuid,
          input.amountInCents ?? courtReservation.amount,
          PaymentChannel.DESK,
        )
        await this.paymentRepository.save(payment)

        const accessToken = await this.reservationAccessTokenStore.issue(
          courtReservation.reservation.uuid,
        )

        const confirmation = createReservationConfirmedMessage(
          court,
          courtReservation.reservation.uuid,
          payment,
          accessToken,
          cancellationDeadlineInHours[CancellationRequester.CUSTOMER],
        )

        return {
          reservationUuid: courtReservation.reservation.uuid,
          confirmation,
        }
      },
    )

    // Outside of the lock, so that a slow email does not block the court.
    await this.sendConfirmation(confirmation)

    return reservationUuid
  }

  /** Sends the confirmation to the customer. A failure is logged and does not throw: the reservation stays made. */
  private async sendConfirmation(
    confirmation: ReservationConfirmedMessage,
  ): Promise<void> {
    try {
      await this.customerNotificationGateway.sendReservationConfirmed(
        confirmation,
      )
    } catch (error) {
      this.logger.error('The reservation confirmation could not be sent', {
        reservationUuid: confirmation.reservationUuid,
        error: error instanceof Error
          ? error.name
          : typeof error,
      })
    }
  }
}
