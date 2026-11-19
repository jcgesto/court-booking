import { CourtNotFoundError } from '../errors/court-not-found.error.js'
import { Injectable } from '@nestjs/common'
import { CourtRepository } from '../../domain/court/court.repository.js'
import { CourtUuid } from '../../domain/court/court-uuid.type.js'
import { Reservation } from '../../domain/reservation/reservation.entity.js'
import { Customer } from '../../domain/customer/customer.entity.js'
import { Email } from '../../domain/customer/email.value-object.js'
import { PhoneNumber } from '../../domain/customer/phone-number.value-object.js'
import { ReservationDate } from '../../domain/shared/reservation-date.value-object.js'
import { LockManager } from '../../../shared/application/lock.manager.js'
import { courtLockKey } from '../reservations.lock-key.js'

export interface ReserveCourtInput {
  courtUuid: CourtUuid
  startTime: string
  endTime: string
  customer: {
    fullName: string
    email: string
    phoneNumber: string
  }
}

@Injectable()
export class ReserveCourtUseCase {
  public constructor(
    private readonly courtRepository: CourtRepository,
    private readonly locks: LockManager,
  ) {}

  public async execute(input: ReserveCourtInput): Promise<void> {
    const { customer: inputCustomer } = input

    const customer = Customer.create(
      inputCustomer.fullName,
      Email.create(inputCustomer.email),
      PhoneNumber.create(inputCustomer.phoneNumber),
    )

    const reservation = Reservation.create(
      input.courtUuid,
      customer,
      ReservationDate.create(input.startTime),
      ReservationDate.create(input.endTime),
    )

    await this.locks.withLock(courtLockKey(input.courtUuid), async () => {
      const court = await this.courtRepository.findByUuid(input.courtUuid)

      if (!court) {
        throw new CourtNotFoundError()
      }

      court.reserveCourt(reservation)

      await this.courtRepository.save(court)
    })
  }
}
