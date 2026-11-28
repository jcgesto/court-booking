import { ReservationNotPendingError } from './reservation-not-pending.error.js'
import { ReservationStatusNotValidForExpirationError } from './reservation-status-not-valid-for-expiration.error.js'
import { ReservationStatusNotValidForActivationError } from './reservation-status-not-valid-for-activation.error.js'
import { ReservationStatusNotValidForCancelationError } from './reservation-status-not-valid-for-cancelation.error.js'
import { CancellationDeadlinePassedError } from './cancellation-deadline-passed.error.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import { CourtUuid } from '../court/court-uuid.type.js'
import { Customer } from '../customer/customer.entity.js'
import { ReservationDate } from '../shared/reservation-date.value-object.js'
import { ReservationStatus } from '../shared/reservation-status.enum.js'
import { ReservationUuid } from './reservation-uuid.type.js'
import { Payment } from '../payment/payment.entity.js'
import { ReservationRange } from '../shared/reservation-range.value-object.js'
import { RefundablePayment } from '../shared/refundable-payment.js'

export const EXPIRATION_TIME_IN_MINUTES = 10

export const CANCELLATION_DEADLINE_IN_HOURS = 24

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
    const uuid = newUuid<ReservationUuid>()
    const payment = Payment.create(
      uuid,
      reservationRange.getReservationSlots() * costPerSlot,
    )

    return new Reservation(
      uuid,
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

  activate(gatewayPaymentId: string | null): void {
    if (
      this._status === ReservationStatus.ACTIVE ||
      this._status === ReservationStatus.COMPLETED
    ) {
      return
    }

    if (
      this._status === ReservationStatus.EXPIRED ||
      this._status === ReservationStatus.CANCELLED
    ) {
      throw new ReservationStatusNotValidForActivationError(this._status)
    }

    this.payment.complete(gatewayPaymentId)

    this._status = ReservationStatus.ACTIVE
  }

  /**
   * Checks whether a reserve can be cancelled at the instant of calling or not.
   * @param requestedAt the club's local time when the cancellation was requested.
   */
  ensureCanBeCancelled(requestedAt: Temporal.PlainDateTime): RefundablePayment {
    if (this._status !== ReservationStatus.ACTIVE) {
      throw new ReservationStatusNotValidForCancelationError(this._status)
    }

    const deadline = this.startTime.value.subtract({
      hours: CANCELLATION_DEADLINE_IN_HOURS,
    })
    const hasDeadlinePassed =
      Temporal.PlainDateTime.compare(requestedAt, deadline) > 0

    if (hasDeadlinePassed) {
      throw new CancellationDeadlinePassedError(
        requestedAt,
        deadline,
        CANCELLATION_DEADLINE_IN_HOURS,
      )
    }

    return this.payment.ensureRefundCanBeRequested()
  }

  /**
   * Cancels a reservation and initiates the refund flow on the payment
   * @param requestedAt the club's local time when the cancellation was requested.
   */
  cancel(requestedAt: Temporal.PlainDateTime, gatewayRefundId: string): void {
    if (this._status === ReservationStatus.CANCELLED) {
      return
    }

    this.ensureCanBeCancelled(requestedAt)

    this.payment.requestRefund(gatewayRefundId)

    this._status = ReservationStatus.CANCELLED
  }

  confirmRefund(): void {
    this.payment.confirmRefund()
  }

  assignCheckoutId(checkoutId: string) {
    if (this.status !== ReservationStatus.PENDING) {
      throw new ReservationNotPendingError()
    }

    this.payment.assignCheckoutId(checkoutId)
  }
}
