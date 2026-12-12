import { ReservationRange } from '../domain/shared/reservation-range.value-object.js'
import {
  getRandomDay,
  getReservationDate,
} from './reservation-date.fixtures.js'

type ReservationRangeOptions = {
  /** HH:mm */
  start: string
  /** HH:mm */
  end: string
} & Partial<{
  /** YYYY-MM-DD */
  day: string
}>

/** A reservation range from `start` to `end` on the same day; the day is random if not given. */
export const getReservationRange = ({
  start,
  end,
  day = getRandomDay(),
}: ReservationRangeOptions): ReservationRange =>
  ReservationRange.create(
    getReservationDate({
      day,
      time: start,
    }),
    getReservationDate({
      day,
      time: end,
    }),
  )
