import { faker } from '@faker-js/faker'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import { Court } from '../../domain/court/court.entity.js'
import { CourtOperatingInterval } from '../../domain/court/court-operating-interval.value-object.js'
import { CourtUuid } from '../../domain/court/court-uuid.type.js'
import { Sport } from '../../domain/court/sport.enum.js'
import { Weekday } from '../../domain/court/week-day.enum.js'
import { getOperatingInterval } from '../court.fixtures.js'
import {
  ReservationBuilder,
  type ReservationBuilderOptions,
} from './reservation.builder.js'

// Weekday is a numeric enum, so Object.values also returns its names.
const ALL_WEEKDAYS = Object.values(Weekday).filter(
  (value): value is Weekday => typeof value === 'number',
)

export type CourtBuilderOptions = Partial<{
  uuid: CourtUuid
  name: string
  sport: Sport
  costPerSlot: number
  operatingIntervals: CourtOperatingInterval[]
}>

/**
 * Builds a stored court, open every day from 08:00 to 22:00 if not given,
 * with the reservations added by `withReservation`.
 * The reservations are restored as given: nothing checks their hours or overlaps.
 */
export class CourtBuilder {
  private readonly reservations: ReservationBuilder[] = []

  constructor(private readonly options: CourtBuilderOptions = {}) {}

  withReservation(
    reservation: ReservationBuilder | ReservationBuilderOptions = {},
  ): this {
    this.reservations.push(
      reservation instanceof ReservationBuilder
        ? reservation
        : new ReservationBuilder(reservation),
    )
    return this
  }

  build(): Court {
    const {
      uuid = newUuid<CourtUuid>(),
      name = faker.company.name(),
      sport = faker.helpers.enumValue(Sport),
      costPerSlot = faker.number.int({
        min: 1,
        max: 5000,
      }),
      operatingIntervals = ALL_WEEKDAYS.map((weekDay) =>
        getOperatingInterval({
          weekDay,
          start: '08:00',
          end: '22:00',
        })),
    } = this.options

    return Court.restore(
      uuid,
      name,
      sport,
      costPerSlot,
      operatingIntervals,
      this.reservations.map((reservation) => reservation.build(uuid)),
    )
  }
}

export const buildCourt = (options?: CourtBuilderOptions): CourtBuilder =>
  new CourtBuilder(options)
