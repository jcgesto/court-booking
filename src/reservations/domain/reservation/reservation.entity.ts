import { CancelledReservationCannotBeCompletedError } from './cancelled-reservation-cannot-be-completed.error.js'
import { ReservationAlreadyCompletedError } from './reservation-already-completed.error.js'
import { ReservationAlreadyCancelledError } from './reservation-already-cancelled.error.js'
import { InvalidReservationPeriodError } from './invalid-reservation-period.error.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import { CourtUuid } from '../court/court-uuid.type.js'
import { Customer } from '../customer/customer.entity.js'
import { ReservationDate } from '../shared/reservation-date.value-object.js'
import { ReservationStatus } from '../shared/reservation-status.enum.js'
import { ReservationUuid } from './reservation-uuid.type.js'

export const EXPIRATION_TIME_IN_MINUTES = 5

export class Reservation {
  private constructor(
    readonly uuid: ReservationUuid,
    readonly courtUuid: CourtUuid,
    readonly customer: Customer,
    readonly startTime: ReservationDate,
    readonly endTime: ReservationDate,
    readonly expiresAt: Date,
    private _status: ReservationStatus,
  ) {}

  static create(
    courtUuid: CourtUuid,
    customer: Customer,
    startTime: ReservationDate,
    endTime: ReservationDate,
  ): Reservation {
    if (Temporal.PlainDateTime.compare(startTime.value, endTime.value) >= 0) {
      throw new InvalidReservationPeriodError(
        'Start time must be before end time.',
      )
    }

    if (!startTime.value.toPlainDate().equals(endTime.value.toPlainDate())) {
      throw new InvalidReservationPeriodError(
        'Reservation must start and end on the same date.',
      )
    }

    return new Reservation(
      newUuid<ReservationUuid>(),
      courtUuid,
      customer,
      startTime,
      endTime,
      this.getExpirationDate(),
      ReservationStatus.PENDING,
    )
  }

  static restore(
    uuid: ReservationUuid,
    courtUuid: CourtUuid,
    customer: Customer,
    startTime: ReservationDate,
    endTime: ReservationDate,
    expiresAt: Date,
    status: ReservationStatus,
  ): Reservation {
    if (Temporal.PlainDateTime.compare(startTime.value, endTime.value) >= 0) {
      throw new InvalidReservationPeriodError(
        'Start time must be before end time.',
      )
    }

    if (!startTime.value.toPlainDate().equals(endTime.value.toPlainDate())) {
      throw new InvalidReservationPeriodError(
        'Reservation must start and end on the same date.',
      )
    }

    return new Reservation(
      uuid,
      courtUuid,
      customer,
      startTime,
      endTime,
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
}
