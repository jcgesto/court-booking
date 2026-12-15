import { Injectable } from '@nestjs/common'
import { CourtRepository } from '../../domain/court/court.repository.js'
import { Customer } from '../../domain/customer/customer.entity.js'
import { Email } from '../../domain/customer/email.value-object.js'
import { PhoneNumber } from '../../domain/customer/phone-number.value-object.js'
import { Payment } from '../../domain/payment/payment.entity.js'
import { PaymentRepository } from '../../domain/payment/payment.repository.js'
import { PaymentChannel } from '../../domain/shared/payment-channel.enum.js'
import { ReservationDate } from '../../domain/shared/reservation-date.value-object.js'
import { ReservationRange } from '../../domain/shared/reservation-range.value-object.js'
import { LockManager } from '../../../shared/application/lock.manager.js'
import { CourtNotFoundError } from '../errors/court-not-found.error.js'
import { courtLockKey } from '../reservations.lock-key.js'
import { ReservationConfirmationService } from '../reservation-confirmation.service.js'
import type { ReserveCourtInput } from './reserve-court.use-case.js'

export interface ReserveCourtAtDeskInput extends ReserveCourtInput {
  /** What the customer pays at the desk. The court's price when left out; 0 is free. */
  amountInCents?: number
}

/** Reserves a court for a customer who pays at the club's desk: no hold and no payment gateway. */
@Injectable()
export class ReserveCourtAtDeskUseCase {
  constructor(
    private readonly courtRepository: CourtRepository,
    private readonly paymentRepository: PaymentRepository,
    private readonly lockManager: LockManager,
    private readonly reservationConfirmationService: ReservationConfirmationService,
  ) {}

  /** @returns the uuid of the reservation. */
  async execute(input: ReserveCourtAtDeskInput): Promise<string> {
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
        )
        await this.courtRepository.save(court)

        const payment = Payment.create(
          courtReservation.reservation.uuid,
          input.amountInCents ?? courtReservation.amount,
          PaymentChannel.DESK,
        )
        await this.paymentRepository.save(payment)

        const confirmation = await this.reservationConfirmationService.prepare(
          court,
          courtReservation.reservation.uuid,
          payment,
        )

        return {
          reservationUuid: courtReservation.reservation.uuid,
          confirmation,
        }
      },
    )

    // Outside of the lock, so that a slow email does not block the court.
    await this.reservationConfirmationService.send(confirmation)

    return reservationUuid
  }
}
