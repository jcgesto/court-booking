import { CancelledReservationCannotBeCompletedError } from './cancelled-reservation-cannot-be-completed.error.js'
import { ReservationAlreadyCompletedError } from './reservation-already-completed.error.js'
import { ReservationAlreadyCancelledError } from './reservation-already-cancelled.error.js'
import { ReservationNotPendingError } from './reservation-not-pending.error.js'
import { ReservationStatusNotValidForExpirationError } from './reservation-status-not-valid-for-expiration.error.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import { CourtUuid } from '../court/court-uuid.type.js'
import { Customer } from '../customer/customer.entity.js'
import { ReservationDate } from '../shared/reservation-date.value-object.js'
import { ReservationStatus } from '../shared/reservation-status.enum.js'
import { ReservationUuid } from './reservation-uuid.type.js'
import { Payment } from '../payment/payment.entity.js'
import { ReservationRange } from '../shared/reservation-range.value-object.js'

export const EXPIRATION_TIME_IN_MINUTES = 10

export class Reservation {
  private constructor(
    readonly uuid: ReservationUuid,
    readonly courtUuid: CourtUuid, // TODO: This property is not needed from a domain layer perspective. Remove
    readonly customer: Customer,
    readonly payment: Payment,
    readonly startTime: ReservationDate,
    readonly endTime: ReservationDate,
    readonly expiresAt: Date,
    private _status: ReservationStatus,
  ) {}

  static create(
    courtUuid: CourtUuid,
    customer: Customer,
    reservationRange: ReservationRange,
    costPerSlot: number,
  ): Reservation {
    const payment = Payment.create(
      reservationRange.getReservationSlots() * costPerSlot,
    )

    return new Reservation(
      newUuid<ReservationUuid>(),
      courtUuid,
      customer,
      payment,
      reservationRange.start,
      reservationRange.end,
      this.getExpirationDate(),
      ReservationStatus.PENDING,
    )
  }

  static restore(
    uuid: ReservationUuid,
    courtUuid: CourtUuid,
    customer: Customer,
    payment: Payment,
    startTime: ReservationDate,
    endTime: ReservationDate,
    expiresAt: Date,
    status: ReservationStatus,
  ): Reservation {
    const reservationRange = ReservationRange.create(startTime, endTime)

    return new Reservation(
      uuid,
      courtUuid,
      customer,
      payment,
      reservationRange.start,
      reservationRange.end,
      expiresAt,
      status,
    )
  }

  private static getExpirationDate(): Date {
    return new Date(Date.now() + EXPIRATION_TIME_IN_MINUTES * 60 * 1000)
  }

  get status(): ReservationStatus {
    return this._status
  }

  expire(): void {
    if (this._status !== ReservationStatus.PENDING) {
      throw new ReservationStatusNotValidForExpirationError(this._status)
    }

    this.payment.expire()

    this._status = ReservationStatus.EXPIRED
  }

  cancel(): void {
    if (this.status === ReservationStatus.CANCELLED) {
      throw new ReservationAlreadyCancelledError()
    }

    if (this.status === ReservationStatus.COMPLETED) {
      throw new ReservationAlreadyCompletedError()
    }

    this._status = ReservationStatus.CANCELLED
  }

  complete(): void {
    if (this.status === ReservationStatus.CANCELLED) {
      throw new CancelledReservationCannotBeCompletedError()
    }

    if (this.status === ReservationStatus.COMPLETED) {
      return
    }

    this._status = ReservationStatus.COMPLETED
  }

  assignCheckoutId(checkoutId: string) {
    if (this.status !== ReservationStatus.PENDING) {
      throw new ReservationNotPendingError()
    }

    this.payment.assignCheckoutId(checkoutId)
  }
}
