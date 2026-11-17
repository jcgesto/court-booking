import { CourtOperatingInterval } from './court-operating-interval.value-object.js'
import { Sport } from './sport.enum.js'
import { CourtUuid } from './court-uuid.type.js'
import { Reservation } from '../reservation/reservation.entity.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'

/**
 * Aggregate root representing a court, protecting the rules needed for ensuring reservation correctness..
 */
export class Court {
  private constructor(
    public readonly uuid: CourtUuid,
    public readonly name: string,
    public readonly sport: Sport,
    public readonly operatingIntervals: CourtOperatingInterval[],
    public readonly activeAndPendingReservations: Reservation[],
  ) {}

  static create(
    name: string,
    sport: Sport,
    operatingIntervals: CourtOperatingInterval[],
  ): Court {
    this.validateOperatingIntervalsDoNotOverlap(operatingIntervals)

    return new Court(newUuid<CourtUuid>(), name, sport, operatingIntervals, [])
  }

  static restore(
    uuid: CourtUuid,
    name: string,
    sport: Sport,
    operatingIntervals: CourtOperatingInterval[],
    activeAndPendingReservations: Reservation[],
  ): Court {
    this.validateOperatingIntervalsDoNotOverlap(operatingIntervals)

    return new Court(
      uuid,
      name,
      sport,
      operatingIntervals,
      activeAndPendingReservations,
    )
  }

  private static validateOperatingIntervalsDoNotOverlap(
    operatingIntervals: CourtOperatingInterval[],
  ): void {
    for (let i = 0; i < operatingIntervals.length; i++) {
      for (let j = i + 1; j < operatingIntervals.length; j++) {
        const interval1 = operatingIntervals[i]
        const interval2 = operatingIntervals[j]
        if (
          interval1.start < interval2.end &&
          interval2.start < interval1.end
        ) {
          throw new Error('Operating intervals cannot overlap.')
        }
      }
    }
  }

  reserveCourt(reservation: Reservation): void {
    this.validateReservationFallsWithinOperatingIntervals(reservation)
    this.validateReservationDoesNotOverlap(reservation)

    this.activeAndPendingReservations.push(reservation)
  }

  private validateReservationFallsWithinOperatingIntervals(
    reservation: Reservation,
  ): void {
    const { startTime, endTime } = reservation

    // Reservation dates keep the club's wall-clock time in their UTC fields,
    // so HH:MM:SS from the ISO string is the local time to compare with.
    const reservationStart = startTime.value.toISOString().slice(11, 19)
    const reservationEnd = endTime.value.toISOString().slice(11, 19)
    const isWithinOperatingIntervals = this.operatingIntervals.some(
      (operatingInterval) => {
        return (
          reservationStart >= operatingInterval.start &&
          reservationEnd <= operatingInterval.end
        )
      },
    )

    if (!isWithinOperatingIntervals) {
      throw new Error('Reservation is outside operating intervals.')
    }
  }

  private validateReservationDoesNotOverlap(reservation: Reservation): void {
    const { startTime, endTime } = reservation

    const reservationStart = startTime.value.toLocaleTimeString()
    const reservationEnd = endTime.value.toLocaleTimeString()

    for (const reservation of this.activeAndPendingReservations) {
      const { startTime: activeStartTime, endTime: activeEndTime } = reservation

      const activeStart = activeStartTime.value.toLocaleTimeString()
      const activeEnd = activeEndTime.value.toLocaleTimeString()

      if (reservationStart < activeEnd && activeStart < reservationEnd) {
        throw new Error('Reservation overlaps with an existing reservation.')
      }
    }
  }
}
