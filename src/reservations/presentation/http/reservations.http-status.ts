import { HttpStatus } from '@nestjs/common'
import type { HttpStatusByError } from '../../../shared/presentation/http/domain-error.filter.js'
import { InvalidUuidError } from '../../../shared/domain/invalid-uuid.error.js'
import { CourtNameAlreadyTakenError } from '../../application/errors/court-name-already-taken.error.js'
import { ClubNotFoundError } from '../../application/errors/club-not-found.error.js'
import { CourtNotFoundError } from '../../application/errors/court-not-found.error.js'
import { PaymentNotFoundError } from '../../application/errors/payment-not-found.error.js'
import { ReservationWithoutPaymentError } from '../../application/errors/reservation-without-payment.error.js'
import { InvalidWebhookSignatureError } from '../../application/errors/invalid-webhook-signature.error.js'
import { InvalidOperatingIntervalError } from '../../domain/court/invalid-operating-interval.error.js'
import { NonPositiveCostPerSlotError } from '../../domain/court/non-positive-cost-per-slot.error.js'
import { OperatingHoursInconsistentWithSlotDurationError } from '../../domain/court/operating-hours-inconsistent-with-slot-duration.error.js'
import { OverlappingOperatingIntervalsError } from '../../domain/court/overlapping-operating-intervals.error.js'
import { ReservationOutsideOperatingHoursError } from '../../domain/court/reservation-outside-operating-hours.error.js'
import { ReservationTimesInconsistentWithSlotDurationError } from '../../domain/court/reservation-times-inconsistent-with-slot-duration.error.js'
import { ReservationOverlapError } from '../../domain/court/reservation-overlap.error.js'
import { InvalidEmailError } from '../../domain/customer/invalid-email.error.js'
import { InvalidPhoneNumberError } from '../../domain/customer/invalid-phone-number.error.js'
import { InvalidReservationDateError } from '../../domain/shared/invalid-reservation-date.error.js'
import { InvalidReservationRangeError } from '../../domain/shared/invalid-reservation-range.error.js'
import { InvalidSlotDurationError } from '../../domain/shared/invalid-slot-duration.error.js'
import { ReservationNotFoundError } from '../../domain/court/reservation-not-found.error.js'
import { PaymentNotRegisteredError } from '../../domain/payment/payment-not-registered.error.js'
import { CheckoutAlreadyAssignedError } from '../../domain/payment/checkout-already-assigned.error.js'
import { InvalidStatusForCompletionError } from '../../domain/payment/invalid-status-for-completion.error.js'
import { InvalidStatusForExpirationError } from '../../domain/payment/invalid-status-for-expiration.error.js'
import { InvalidStatusForRefundConfirmationError } from '../../domain/payment/invalid-status-for-refund-confirmation.error.js'
import { InvalidStatusForRefundFailureError } from '../../domain/payment/invalid-status-for-refund-failure.error.js'
import { InvalidStatusForRefundRequestError } from '../../domain/payment/invalid-status-for-refund-request.error.js'
import { NegativeAmountError } from '../../domain/payment/negative-amount.error.js'
import { NothingChargedToRefundError } from '../../domain/payment/nothing-charged-to-refund.error.js'
import { CancellationDeadlinePassedError } from '../../domain/reservation/cancellation-deadline-passed.error.js'
import { InvalidDeadlineInHoursError } from '../../domain/reservation/invalid-deadline-in-hours.error.js'
import { PendingReservationWithoutExpirationError } from '../../domain/reservation/pending-reservation-without-expiration.error.js'
import { ReservationStatusNotValidForActivationError } from '../../domain/reservation/reservation-status-not-valid-for-activation.error.js'
import { ReservationStatusNotValidForCancellationError } from '../../domain/reservation/reservation-status-not-valid-for-cancellation.error.js'
import { ReservationStatusNotValidForExpirationError } from '../../domain/reservation/reservation-status-not-valid-for-expiration.error.js'

/** What the API answers for each error of the reservations context. */
export const reservationsHttpStatus: HttpStatusByError = [
  [InvalidEmailError, HttpStatus.BAD_REQUEST],
  [InvalidPhoneNumberError, HttpStatus.BAD_REQUEST],
  [InvalidReservationDateError, HttpStatus.BAD_REQUEST],
  [InvalidOperatingIntervalError, HttpStatus.BAD_REQUEST],
  [InvalidReservationRangeError, HttpStatus.BAD_REQUEST],
  [OverlappingOperatingIntervalsError, HttpStatus.BAD_REQUEST],
  [NonPositiveCostPerSlotError, HttpStatus.BAD_REQUEST],
  [InvalidUuidError, HttpStatus.BAD_REQUEST],
  [InvalidWebhookSignatureError, HttpStatus.BAD_REQUEST],
  [NegativeAmountError, HttpStatus.BAD_REQUEST],

  [ClubNotFoundError, HttpStatus.NOT_FOUND],
  [CourtNotFoundError, HttpStatus.NOT_FOUND],
  [ReservationNotFoundError, HttpStatus.NOT_FOUND],
  [PaymentNotFoundError, HttpStatus.NOT_FOUND],

  [CourtNameAlreadyTakenError, HttpStatus.CONFLICT],
  [OperatingHoursInconsistentWithSlotDurationError, HttpStatus.CONFLICT],
  [ReservationOutsideOperatingHoursError, HttpStatus.CONFLICT],
  [ReservationTimesInconsistentWithSlotDurationError, HttpStatus.CONFLICT],
  [ReservationOverlapError, HttpStatus.CONFLICT],
  [ReservationStatusNotValidForActivationError, HttpStatus.CONFLICT],
  [ReservationStatusNotValidForCancellationError, HttpStatus.CONFLICT],
  [ReservationStatusNotValidForExpirationError, HttpStatus.CONFLICT],
  [CancellationDeadlinePassedError, HttpStatus.CONFLICT],
  [PaymentNotRegisteredError, HttpStatus.CONFLICT],
  [CheckoutAlreadyAssignedError, HttpStatus.CONFLICT],
  [InvalidStatusForCompletionError, HttpStatus.CONFLICT],
  [InvalidStatusForExpirationError, HttpStatus.CONFLICT],
  [InvalidStatusForRefundRequestError, HttpStatus.CONFLICT],
  [InvalidStatusForRefundConfirmationError, HttpStatus.CONFLICT],
  [InvalidStatusForRefundFailureError, HttpStatus.CONFLICT],
  [NothingChargedToRefundError, HttpStatus.CONFLICT],

  [ReservationWithoutPaymentError, HttpStatus.INTERNAL_SERVER_ERROR],

  [InvalidDeadlineInHoursError, HttpStatus.INTERNAL_SERVER_ERROR],
  [InvalidSlotDurationError, HttpStatus.INTERNAL_SERVER_ERROR],
  [PendingReservationWithoutExpirationError, HttpStatus.INTERNAL_SERVER_ERROR],
]
