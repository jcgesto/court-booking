import { ReservationOverlapError } from './reservation-overlap.error.js'
import { ReservationOutsideOperatingHoursError } from './reservation-outside-operating-hours.error.js'
import { OverlappingOperatingIntervalsError } from './overlapping-operating-intervals.error.js'
import { CourtOperatingInterval } from './court-operating-interval.value-object.js'
import { Sport } from './sport.enum.js'
import { CourtUuid } from './court-uuid.type.js'
import { Reservation } from '../reservation/reservation.entity.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import { NonPositiveCostPerSlotError } from './non-positive-cost-per-slot.error.js'
import { Customer } from '../customer/customer.entity.js'
import { ReservationRange } from '../shared/reservation-range.value-object.js'
import { ReservationUuid } from '../reservation/reservation-uuid.type.js'
import { ReservationNotFoundError } from './reservation-not-found.error.js'
import { CourtReservation } from './court-reservation.type.js'
import { SlotDuration } from '../shared/slot-duration.value-object.js'
import { ReservationTimesInconsistentWithSlotDurationError } from './reservation-times-inconsistent-with-slot-duration.error.js'
import { PaymentChannel } from '../shared/payment-channel.enum.js'
import { SlotDuration } from '../shared/slot-duration.value-object.js'
import { OperatingHoursInconsistentWithSlotDurationError } from './operating-hours-inconsistent-with-slot-duration.error.js'

/**
 * Aggregate root representing a court, protecting the rules needed for ensuring reservation correctness..
 */
export class Court {
  private constructor(
    public readonly uuid: CourtUuid,
    public readonly name: string,
    public readonly sport: Sport,
    public readonly costPerSlot: number,
    public readonly operatingIntervals: CourtOperatingInterval[],
    public readonly activeAndPendingReservations: Reservation[],
  ) {}

  static create(
    name: string,
    sport: Sport,
    costPerSlot: number,
    operatingIntervals: CourtOperatingInterval[],
    slotDuration: SlotDuration,
  ): Court {
    this.validateOperatingIntervalsDoNotOverlap(operatingIntervals)
    this.validateOperatingIntervalsAreConsistentWithSlotDuration(
      operatingIntervals,
      slotDuration,
    )

    if (costPerSlot <= 0) {
      throw new NonPositiveCostPerSlotError()
    }

    return new Court(
      newUuid<CourtUuid>(),
      name,
      sport,
      costPerSlot,
      operatingIntervals,
      [],
    )
  }

  static restore(
    uuid: CourtUuid,
    name: string,
    sport: Sport,
    costPerSlot: number,
    operatingIntervals: CourtOperatingInterval[],
    activeAndPendingReservations: Reservation[],
  ): Court {
    this.validateOperatingIntervalsDoNotOverlap(operatingIntervals)

    if (costPerSlot <= 0) {
      throw new NonPositiveCostPerSlotError()
    }

    return new Court(
      uuid,
      name,
      sport,
      costPerSlot,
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
          interval1.weekDay === interval2.weekDay
          && interval1.start < interval2.end
          && interval2.start < interval1.end
        ) {
          throw new OverlappingOperatingIntervalsError()
        }
      }
    }
  }

  private static validateOperatingIntervalsAreConsistentWithSlotDuration(
    operatingIntervals: CourtOperatingInterval[],
    slotDuration: SlotDuration,
  ): void {
    for (const interval of operatingIntervals) {
      const startsOnSlot = slotDuration.allows(
        Temporal.PlainTime.from(interval.start),
      )
      const endsOnSlot = slotDuration.allows(
        Temporal.PlainTime.from(interval.end),
      )

      if (!startsOnSlot || !endsOnSlot) {
        throw new OperatingHoursInconsistentWithSlotDurationError(
          interval.start,
          interval.end,
          slotDuration.value,
        )
      }
    }
  }

  /**
   * Reserves the court for a range of time. An online reservation is pending until it is paid; one paid at the desk is active at once.
   * Returns the reservation and the amount to be paid for it: its number of slots, counted with the given slot duration, by the court's cost per slot.
   * The times of the range must be consistent with the slot duration, which is the club's: it is checked only here, never when a reservation is loaded.
   */
  reserveCourt(
    customer: Customer,
    reservationRange: ReservationRange,
    channel: PaymentChannel,
    slotDuration: SlotDuration,
  ): CourtReservation {
    this.validateReservationTimesConsistentWithSlotDuration(
      reservationRange,
      slotDuration,
    )

    const reservation = Reservation.create(
      this.uuid,
      customer,
      reservationRange,
      channel,
    )

    this.validateReservationFallsWithinOperatingIntervals(reservation)
    this.validateReservationDoesNotOverlap(reservation)

    this.activeAndPendingReservations.push(reservation)

    return {
      reservation,
      amount: this.getReservationAmount(reservation, slotDuration),
    }
  }

  private getReservationAmount(
    reservation: Reservation,
    slotDuration: SlotDuration,
  ) {
    return reservation.getReservationSlots(slotDuration) * this.costPerSlot
  }

  private validateReservationTimesConsistentWithSlotDuration(
    reservationRange: ReservationRange,
    slotDuration: SlotDuration,
  ): void {
    const {
      start,
      end,
    } = reservationRange

    if (
      !slotDuration.allows(start.value.toPlainTime())
      || !slotDuration.allows(end.value.toPlainTime())
    ) {
      throw new ReservationTimesInconsistentWithSlotDurationError(
        start.value,
        end.value,
        slotDuration.value,
      )
    }
  }

  private validateReservationFallsWithinOperatingIntervals(
    reservation: Reservation,
  ): void {
    const reservationWeekDay = reservation.startTime.value.dayOfWeek
    const weekDayOperatingIntervals = this.operatingIntervals.filter(
      (interval) => {
        return interval.weekDay === reservationWeekDay
      },
    )

    const reservationStart = reservation.startTime.value
      .toPlainTime()
      .toString()
    const reservationEnd = reservation.endTime.value.toPlainTime().toString()

    const isWithinOperatingIntervals = weekDayOperatingIntervals.some(
      (operatingInterval) => {
        return (
          reservationStart >= operatingInterval.start
          && reservationEnd <= operatingInterval.end
        )
      },
    )

    if (!isWithinOperatingIntervals) {
      throw new ReservationOutsideOperatingHoursError()
    }
  }

  private validateReservationDoesNotOverlap(reservation: Reservation): void {
    const {
      startTime,
      endTime,
    } = reservation

    for (const active of this.activeAndPendingReservations) {
      if (
        Temporal.PlainDateTime.compare(startTime.value, active.endTime.value)
        < 0
        && Temporal.PlainDateTime.compare(active.startTime.value, endTime.value)
        < 0
      ) {
        throw new ReservationOverlapError()
      }
    }
  }

  expireReservation(reservationUuid: ReservationUuid): void {
    this.findReservation(reservationUuid).expire()
  }

  /**
   * Activates a pending reservation of the court once it is paid. An active or completed reservation is left as it is.
   * @returns whether this call activated it: false when it already was.
   */
  activateReservation(reservationUuid: ReservationUuid): boolean {
    return this.findReservation(reservationUuid).activate()
  }

  /**
   * Checks whether a reservation of the court can be canceled at the instant of calling or not.
   * @param requestedAt the club's local time when the cancellation was requested.
   * @param deadlineInHours how many hours before the reservation starts it can still be canceled, a whole number, zero or more.
   */
  ensureReservationCanBeCanceled(
    reservationUuid: ReservationUuid,
    requestedAt: Temporal.PlainDateTime,
    deadlineInHours: number,
  ): void {
    this.findReservation(reservationUuid).ensureCanBeCanceled(
      requestedAt,
      deadlineInHours,
    )
  }

  /**
   * Cancels a reservation of the court.
   * @param requestedAt the club's local time when the cancellation was requested.
   * @param deadlineInHours how many hours before the reservation starts it can still be canceled, a whole number, zero or more.
   */
  cancelReservation(
    reservationUuid: ReservationUuid,
    requestedAt: Temporal.PlainDateTime,
    deadlineInHours: number,
  ): void {
    this.findReservation(reservationUuid).cancel(requestedAt, deadlineInHours)
  }

  /**
   * Finds an active or pending reservation of the court, and throws ReservationNotFoundError if the court has none with that uuid.
   */
  findReservation(reservationUuid: ReservationUuid): Reservation {
    const reservation = this.activeAndPendingReservations.find(
      (r) => r.uuid === reservationUuid,
    )

    if (!reservation) {
      throw new ReservationNotFoundError()
    }

    return reservation
  }

  /**
   * Cancels a reservation of the court whose payment has already been refunded. It must be active, but the cancellation deadline does not apply.
   */
  cancelReservationAfterRefund(reservationUuid: ReservationUuid): void {
    this.findReservation(reservationUuid).cancelAfterRefund()
  }
}
