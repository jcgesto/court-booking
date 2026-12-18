import { ReservationStatusNotValidForExpirationError } from './reservation-status-not-valid-for-expiration.error.js'
import { ReservationStatusNotValidForActivationError } from './reservation-status-not-valid-for-activation.error.js'
import { ReservationStatusNotValidForCancellationError } from './reservation-status-not-valid-for-cancellation.error.js'
import { CancellationDeadlinePassedError } from './cancellation-deadline-passed.error.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import { CourtUuid } from '../court/court-uuid.type.js'
import { Customer } from '../customer/customer.entity.js'
import { ReservationDate } from '../shared/reservation-date.value-object.js'
import { ReservationStatus } from '../shared/reservation-status.enum.js'
import { ReservationUuid } from './reservation-uuid.type.js'
import { ReservationRange } from '../shared/reservation-range.value-object.js'
import { InvalidDeadlineInHoursError } from './invalid-deadline-in-hours.error.js'
import { PendingReservationWithoutExpirationError } from './pending-reservation-without-expiration.error.js'
import { PaymentChannel } from '../shared/payment-channel.enum.js'
import type { SlotDuration } from '../shared/slot-duration.value-object.js'

export const EXPIRATION_TIME_IN_MINUTES = 10

export class Reservation {
  private constructor(
    readonly uuid: ReservationUuid,
    readonly courtUuid: CourtUuid, // TODO: This property is not needed from a domain layer perspective. Remove
    readonly customer: Customer,
    readonly startTime: ReservationDate,
    readonly endTime: ReservationDate,
    readonly expiresAt: Date | null,
    private _status: ReservationStatus,
  ) {
    if (_status === ReservationStatus.PENDING && expiresAt === null) {
      throw new PendingReservationWithoutExpirationError()
    }
  }

  static create(
    courtUuid: CourtUuid,
    customer: Customer,
    reservationRange: ReservationRange,
    channel: PaymentChannel,
  ): Reservation {
    const isOnline = channel === PaymentChannel.ONLINE

    return new Reservation(
      newUuid<ReservationUuid>(),
      courtUuid,
      customer,
      reservationRange.start,
      reservationRange.end,
      isOnline
        ? this.getExpirationDate()
        : null,
      isOnline
        ? ReservationStatus.PENDING
        : ReservationStatus.ACTIVE,
    )
  }

  static restore(
    uuid: ReservationUuid,
    courtUuid: CourtUuid,
    customer: Customer,
    startTime: ReservationDate,
    endTime: ReservationDate,
    expiresAt: Date | null,
    status: ReservationStatus,
  ): Reservation {
    const reservationRange = ReservationRange.create(startTime, endTime)

    return new Reservation(
      uuid,
      courtUuid,
      customer,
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

  /** Number of slots between the start and the end of the reservation. */
  getReservationSlots(slotDuration: SlotDuration): number {
    return ReservationRange.create(
      this.startTime,
      this.endTime,
    ).getReservationSlots(slotDuration)
  }

  expire(): void {
    if (this._status !== ReservationStatus.PENDING) {
      throw new ReservationStatusNotValidForExpirationError(this._status)
    }

    this._status = ReservationStatus.EXPIRED
  }

  /**
   * Activates a pending reservation once it is paid. An active or completed reservation is left as it is.
   * @returns whether this call activated it: false when it already was.
   */
  activate(): boolean {
    if (
      this._status === ReservationStatus.ACTIVE
      || this._status === ReservationStatus.COMPLETED
    ) {
      return false
    }

    if (
      this._status === ReservationStatus.EXPIRED
      || this._status === ReservationStatus.CANCELED
    ) {
      throw new ReservationStatusNotValidForActivationError(this._status)
    }

    this._status = ReservationStatus.ACTIVE

    return true
  }

  /**
   * Checks whether a reservation can be canceled at the instant of calling or not. The status of the reservation is checked, as well as if the deadline to cancel a reservation has passed.
   * @param requestedAt the club's local time when the cancellation was requested.
   * @param deadlineInHours how many hours before the reservation starts it can still be canceled, a whole number, zero or more.
   */
  ensureCanBeCanceled(
    requestedAt: Temporal.PlainDateTime,
    deadlineInHours: number,
  ): void {
    if (!Number.isInteger(deadlineInHours) || deadlineInHours < 0) {
      throw new InvalidDeadlineInHoursError(deadlineInHours)
    }

    if (this._status !== ReservationStatus.ACTIVE) {
      throw new ReservationStatusNotValidForCancellationError(this._status)
    }

    const deadline = this.startTime.value.subtract({
      hours: deadlineInHours,
    })
    const hasDeadlinePassed = Temporal.PlainDateTime.compare(requestedAt, deadline) > 0

    if (hasDeadlinePassed) {
      throw new CancellationDeadlinePassedError(
        requestedAt,
        deadline,
        deadlineInHours,
      )
    }
  }

  /**
   * Cancels a reservation.
   * @param requestedAt the club's local time when the cancellation was requested.
   * @param deadlineInHours how many hours before the reservation starts it can still be canceled, a whole number, zero or more.
   */
  cancel(requestedAt: Temporal.PlainDateTime, deadlineInHours: number): void {
    if (this._status === ReservationStatus.CANCELED) {
      return
    }

    this.ensureCanBeCanceled(requestedAt, deadlineInHours)

    this._status = ReservationStatus.CANCELED
  }

  /**
   * Cancels a reservation whose payment has already been refunded. It must be active, but the cancellation deadline does not apply.
   */
  cancelAfterRefund(): void {
    if (this._status === ReservationStatus.CANCELED) {
      return
    }

    if (this._status !== ReservationStatus.ACTIVE) {
      throw new ReservationStatusNotValidForCancellationError(this._status)
    }

    this._status = ReservationStatus.CANCELED
  }
}
