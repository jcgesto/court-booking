import { newUuid } from '../../../shared/domain/uuid.type.js'
import { CourtUuid } from '../court/court-uuid.type.js'
import { CustomerUuid } from '../customer/customer-uuid.type.js'
import { ReservationDate } from '../shared/reservation-date.value-object.js'
import { ReservationStatus } from '../shared/reservation-status.enum.js'
import { ReservationUuid } from './reservation-uuid.type.js'

const EXPIRATION_TIME_IN_MINUTES = 15

export class Reservation {
  private constructor(
    readonly uuid: ReservationUuid,
    readonly courtUuid: CourtUuid,
    readonly customerUuid: CustomerUuid,
    readonly startTime: ReservationDate,
    readonly endTime: ReservationDate,
    readonly expiresAt: Date,
    private _status: ReservationStatus,
  ) {}

  static create(
    courtUuid: CourtUuid,
    customerUuid: CustomerUuid,
    startTime: ReservationDate,
    endTime: ReservationDate,
  ): Reservation {
    if (startTime.value >= endTime.value) {
      throw new Error('Start time must be before end time.')
    }

    return new Reservation(
      newUuid<ReservationUuid>(),
      courtUuid,
      customerUuid,
      startTime,
      endTime,
      this.getExpirationDate(),
      ReservationStatus.PENDING,
    )
  }

  static restore(
    uuid: ReservationUuid,
    courtUuid: CourtUuid,
    customerUuid: CustomerUuid,
    startTime: ReservationDate,
    endTime: ReservationDate,
    expiresAt: Date,
    status: ReservationStatus,
  ): Reservation {
    if (startTime.value >= endTime.value) {
      throw new Error('Start time must be before end time.')
    }

    return new Reservation(
      uuid,
      courtUuid,
      customerUuid,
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
      throw new Error('Reservation is already cancelled.')
    }

    this._status = ReservationStatus.CANCELLED
  }

  complete(): void {
    if (this.status === ReservationStatus.COMPLETED) {
      return
    }

    this._status = ReservationStatus.COMPLETED
  }
}
