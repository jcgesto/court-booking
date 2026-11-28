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
import { RefundablePayment } from '../shared/refundable-payment.js'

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
  ): Court {
    this.validateOperatingIntervalsDoNotOverlap(operatingIntervals)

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
          interval1.weekDay === interval2.weekDay &&
          interval1.start < interval2.end &&
          interval2.start < interval1.end
        ) {
          throw new OverlappingOperatingIntervalsError()
        }
      }
    }
  }

  reserveCourt(
    customer: Customer,
    reservationRange: ReservationRange,
  ): Reservation {
    const reservation = Reservation.create(
      this.uuid,
      customer,
      reservationRange,
      this.costPerSlot,
    )

    this.validateReservationFallsWithinOperatingIntervals(reservation)
    this.validateReservationDoesNotOverlap(reservation)

    this.activeAndPendingReservations.push(reservation)

    return reservation
  }

  assignReservationCheckoutId(
    reservationUuid: ReservationUuid,
    checkoutId: string,
  ) {
    this.findReservation(reservationUuid).assignCheckoutId(checkoutId)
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
          reservationStart >= operatingInterval.start &&
          reservationEnd <= operatingInterval.end
        )
      },
    )

    if (!isWithinOperatingIntervals) {
      throw new ReservationOutsideOperatingHoursError()
    }
  }

  private validateReservationDoesNotOverlap(reservation: Reservation): void {
    const { startTime, endTime } = reservation

    for (const active of this.activeAndPendingReservations) {
      if (
        Temporal.PlainDateTime.compare(startTime.value, active.endTime.value) <
          0 &&
        Temporal.PlainDateTime.compare(active.startTime.value, endTime.value) <
          0
      ) {
        throw new ReservationOverlapError()
      }
    }
  }

  expireReservation(reservationUuid: ReservationUuid): void {
    this.findReservation(reservationUuid).expire()
  }

  activateReservation(
    reservationUuid: ReservationUuid,
    gatewayPaymentId: string | null,
  ): void {
    this.findReservation(reservationUuid).activate(gatewayPaymentId)
  }

  /**
   * Checks whether a reservation of the court can be cancelled at the instant of calling or not.
   * Returns the information needed for the refund in case it is cancellable
   * @param requestedAt the club's local time when the cancellation was requested.
   */
  ensureReservationCanBeCancelled(
    reservationUuid: ReservationUuid,
    requestedAt: Temporal.PlainDateTime,
  ): RefundablePayment {
    return this.findReservation(reservationUuid).ensureCanBeCancelled(
      requestedAt,
    )
  }

  /**
   * Cancels a reservation of the court and initiates the refund flow on its payment.
   * @param requestedAt the club's local time when the cancellation was requested.
   * @param gatewayRefundId the payment gateway's id for the refund of the reservation's payment.
   */
  cancelReservation(
    reservationUuid: ReservationUuid,
    requestedAt: Temporal.PlainDateTime,
    gatewayRefundId: string,
  ): void {
    this.findReservation(reservationUuid).cancel(requestedAt, gatewayRefundId)
  }

  /** Confirms that the refund of a cancelled reservation's payment has been sent. */
  confirmReservationRefund(reservationUuid: ReservationUuid): void {
    this.findReservation(reservationUuid).confirmRefund()
  }

  private findReservation(reservationUuid: ReservationUuid): Reservation {
    const reservation = this.activeAndPendingReservations.find(
      (r) => r.uuid === reservationUuid,
    )

    if (!reservation) {
      throw new ReservationNotFoundError()
    }

    return reservation
  }
}
