import { faker } from '@faker-js/faker'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import { CourtUuid } from '../../domain/court/court-uuid.type.js'
import { Customer } from '../../domain/customer/customer.entity.js'
import { Reservation } from '../../domain/reservation/reservation.entity.js'
import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { ReservationStatus } from '../../domain/shared/reservation-status.enum.js'
import { getCustomer } from '../customer.fixtures.js'
import { getRandomDay } from '../reservation-date.fixtures.js'
import { getReservationRange } from '../reservation-range.fixtures.js'

export type ReservationBuilderOptions = Partial<{
  uuid: ReservationUuid
  customer: Customer
  /** YYYY-MM-DD */
  day: string
  /** HH:mm */
  start: string
  /** HH:mm */
  end: string
  expiresAt: Date | null
  status: ReservationStatus
}>

/**
 * Builds a stored reservation: `PENDING`, from 10:00 to 11:00 on a random day,
 * with its hold ending at a random time in the next day, unless given.
 */
export class ReservationBuilder {
  constructor(private readonly options: ReservationBuilderOptions = {}) {}

  /** `courtUuid` is passed by the court that holds the reservation. */
  build(courtUuid = newUuid<CourtUuid>()): Reservation {
    const {
      uuid = newUuid<ReservationUuid>(),
      customer = getCustomer(),
      day = getRandomDay(),
      start = '10:00',
      end = '11:00',
      expiresAt = faker.date.soon(),
      status = ReservationStatus.PENDING,
    } = this.options
    const range = getReservationRange({
      day,
      start,
      end,
    })

    return Reservation.restore(
      uuid,
      courtUuid,
      customer,
      range.start,
      range.end,
      expiresAt,
      status,
    )
  }
}

export const buildReservation = (
  options?: ReservationBuilderOptions,
): ReservationBuilder => new ReservationBuilder(options)
