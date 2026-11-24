import { HttpStatus } from '@nestjs/common'
import type { HttpStatusByError } from '../../../shared/presentation/http/domain-error.filter.js'
import { CourtNameAlreadyTakenError } from '../../application/errors/court-name-already-taken.error.js'
import { CourtNotFoundError } from '../../application/errors/court-not-found.error.js'
import { InvalidWebhookSignatureError } from '../../application/errors/invalid-webhook-signature.error.js'
import { InvalidOperatingIntervalError } from '../../domain/court/invalid-operating-interval.error.js'
import { OverlappingOperatingIntervalsError } from '../../domain/court/overlapping-operating-intervals.error.js'
import { ReservationOutsideOperatingHoursError } from '../../domain/court/reservation-outside-operating-hours.error.js'
import { ReservationOverlapError } from '../../domain/court/reservation-overlap.error.js'
import { InvalidEmailError } from '../../domain/customer/invalid-email.error.js'
import { InvalidPhoneNumberError } from '../../domain/customer/invalid-phone-number.error.js'
import { CancelledReservationCannotBeCompletedError } from '../../domain/reservation/cancelled-reservation-cannot-be-completed.error.js'
import { ReservationAlreadyCancelledError } from '../../domain/reservation/reservation-already-cancelled.error.js'
import { ReservationAlreadyCompletedError } from '../../domain/reservation/reservation-already-completed.error.js'
import { InvalidReservationDateError } from '../../domain/shared/invalid-reservation-date.error.js'
import { InvalidReservationRangeError } from '../../domain/shared/invalid-reservation-range.error.js'
import { ReservationNotFoundError } from '../../domain/court/reservation-not-found.error.js'
import { ReservationNotPendingError } from '../../domain/reservation/reservation-not-pending.error.js'
import { PaymentNotRegisteredError } from '../../domain/payment/payment-not-registered.error.js'
import { CheckoutAlreadyAssignedError } from '../../domain/payment/checkout-already-assigned.error.js'
import { InvalidStatusForExpirationError } from '../../domain/payment/invalid-status-for-expiration.error.js'
import { ReservationStatusNotValidForExpirationError } from '../../domain/reservation/reservation-status-not-valid-for-expiration.error.js'

/** What the API answers for each error of the reservations context. */
export const reservationsHttpStatus: HttpStatusByError = [
  // Invalid data
  [InvalidEmailError, HttpStatus.BAD_REQUEST],
  [InvalidPhoneNumberError, HttpStatus.BAD_REQUEST],
  [InvalidReservationDateError, HttpStatus.BAD_REQUEST],
  [InvalidOperatingIntervalError, HttpStatus.BAD_REQUEST],
  [InvalidReservationRangeError, HttpStatus.BAD_REQUEST],
  [OverlappingOperatingIntervalsError, HttpStatus.BAD_REQUEST],
  [InvalidWebhookSignatureError, HttpStatus.BAD_REQUEST],

  // Not found
  [CourtNotFoundError, HttpStatus.NOT_FOUND],
  [ReservationNotFoundError, HttpStatus.NOT_FOUND],

  // Conflicts with the current state or a business rule
  [CourtNameAlreadyTakenError, HttpStatus.CONFLICT],
  [ReservationOutsideOperatingHoursError, HttpStatus.CONFLICT],
  [ReservationOverlapError, HttpStatus.CONFLICT],
  [ReservationAlreadyCancelledError, HttpStatus.CONFLICT],
  [ReservationAlreadyCompletedError, HttpStatus.CONFLICT],
  [CancelledReservationCannotBeCompletedError, HttpStatus.CONFLICT],
  [ReservationNotPendingError, HttpStatus.CONFLICT],
  [PaymentNotRegisteredError, HttpStatus.CONFLICT],
  [CheckoutAlreadyAssignedError, HttpStatus.CONFLICT],
  [ReservationStatusNotValidForExpirationError, HttpStatus.CONFLICT],
  [InvalidStatusForExpirationError, HttpStatus.CONFLICT],
]
