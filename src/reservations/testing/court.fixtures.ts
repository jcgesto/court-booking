import { faker } from '@faker-js/faker'
import { Court } from '../domain/court/court.entity.js'
import { CourtOperatingInterval } from '../domain/court/court-operating-interval.value-object.js'
import { Sport } from '../domain/court/sport.enum.js'
import { Weekday } from '../domain/court/week-day.enum.js'
import { SlotDuration } from '../domain/shared/slot-duration.value-object.js'

type OperatingIntervalOptions = {
  weekDay: Weekday
  /** HH:mm */
  start: string
  /** HH:mm */
  end: string
}

/** An operating interval on `weekDay`, from `start` to `end`. */
export const getOperatingInterval = ({
  weekDay,
  start,
  end,
}: OperatingIntervalOptions): CourtOperatingInterval =>
  CourtOperatingInterval.create(weekDay, `${start}:00`, `${end}:00`)

type CourtOptions = {
  operatingIntervals: CourtOperatingInterval[]
} & Partial<{
  name: string
  sport: Sport
  costPerSlot: number
  slotDuration: SlotDuration
}>

/** A new court with the given operating intervals; the rest is random if not given, except the slot duration, which is the club's current one. */
export const getCourt = ({
  operatingIntervals,
  name = faker.company.name(),
  sport = faker.helpers.enumValue(Sport),
  costPerSlot = faker.number.int({
    min: 1,
    max: 5000,
  }),
  slotDuration = SlotDuration.create(30),
}: CourtOptions): Court =>
  Court.create(name, sport, costPerSlot, operatingIntervals, slotDuration)
