import { newUuid } from '../../../shared/domain/uuid.type.js'
import { InvalidStatusForExpirationError } from './invalid-status-for-expiration.error.js'
import { InvalidStatusForCompletionError } from './invalid-status-for-completion.error.js'
import { InvalidStatusForRefundRequestError } from './invalid-status-for-refund-request.error.js'
import { InvalidStatusForRefundConfirmationError } from './invalid-status-for-refund-confirmation.error.js'
import { InvalidStatusForRefundFailureError } from './invalid-status-for-refund-failure.error.js'
import { NothingChargedToRefundError } from './nothing-charged-to-refund.error.js'
import { NegativeAmountError } from './negative-amount.error.js'
import { PaymentNotRegisteredError } from './payment-not-registered.error.js'
import { CheckoutAlreadyAssignedError } from './checkout-already-assigned.error.js'
import { PaymentStatus } from './payment-status.enum.js'
import { PaymentUuid } from './payment-uuid.type.js'
import { ReservationUuid } from '../reservation/reservation-uuid.type.js'
import { RefundablePayment } from '../shared/refundable-payment.type.js'
import { PaymentChannel } from '../shared/payment-channel.enum.js'

export class Payment {
  private constructor(
    readonly uuid: PaymentUuid,
    readonly reservationUuid: ReservationUuid,
    readonly amount: number,
    readonly channel: PaymentChannel,
    private _status: PaymentStatus,
    private _checkoutId: string | null,
    private _gatewayPaymentId: string | null,
    private _gatewayRefundId: string | null,
  ) {}

  static create(
    reservationUuid: ReservationUuid,
    amount: number,
    channel: PaymentChannel,
  ) {
    if (amount < 0) {
      throw new NegativeAmountError()
    }

    return new Payment(
      newUuid<PaymentUuid>(),
      reservationUuid,
      amount,
      channel,
      channel === PaymentChannel.ONLINE
        ? PaymentStatus.REGISTERED
        : PaymentStatus.COMPLETED,
      null,
      null,
      null,
    )
  }

  static restore(
    uuid: PaymentUuid,
    reservationUuid: ReservationUuid,
    amount: number,
    channel: PaymentChannel,
    status: PaymentStatus,
    checkoutId: string | null,
    gatewayPaymentId: string | null,
    gatewayRefundId: string | null,
  ) {
    if (amount < 0) {
      throw new NegativeAmountError()
    }

    return new Payment(
      uuid,
      reservationUuid,
      amount,
      channel,
      status,
      checkoutId,
      gatewayPaymentId,
      gatewayRefundId,
    )
  }

  get status(): PaymentStatus {
    return this._status
  }

  /** The payment gateway's id for the page where this payment is made, if it has one. */
  get checkoutId(): string | null {
    return this._checkoutId
  }

  /** The payment gateway's id for this payment, if it has one. */
  get gatewayPaymentId(): string | null {
    return this._gatewayPaymentId
  }

  /** The payment gateway's id for the refund of this payment, if it has one. */
  get gatewayRefundId(): string | null {
    return this._gatewayRefundId
  }

  /** Whether the money of this payment is returned at the club's desk, outside the platform, when its reservation is canceled. */
  isRefundedAtDesk(): boolean {
    return this.channel === PaymentChannel.DESK
  }

  expire(): void {
    if (this.status !== PaymentStatus.REGISTERED) {
      throw new InvalidStatusForExpirationError(this.status)
    }

    this._status = PaymentStatus.EXPIRED
  }

  complete(gatewayPaymentId: string | null): void {
    if (this._status === PaymentStatus.COMPLETED) {
      return
    }

    if (this.status !== PaymentStatus.REGISTERED) {
      throw new InvalidStatusForCompletionError(this.status)
    }

    this._status = PaymentStatus.COMPLETED
    this._gatewayPaymentId = gatewayPaymentId
  }

  ensureRefundCanBeRequested(): RefundablePayment {
    if (this._status !== PaymentStatus.COMPLETED) {
      throw new InvalidStatusForRefundRequestError(this._status)
    }

    if (this._gatewayPaymentId === null) {
      throw new NothingChargedToRefundError()
    }

    return {
      paymentUuid: this.uuid,
      gatewayPaymentId: this._gatewayPaymentId,
    }
  }

  requestRefund(gatewayRefundId: string): void {
    this.ensureRefundCanBeRequested()

    this._status = PaymentStatus.REFUND_REQUESTED
    this._gatewayRefundId = gatewayRefundId
  }

  confirmRefund(): void {
    const isRefundSettled = this._status === PaymentStatus.REFUND_CONFIRMED
      || this._status === PaymentStatus.REFUND_FAILED

    if (isRefundSettled) {
      return
    }

    if (this._status !== PaymentStatus.REFUND_REQUESTED) {
      throw new InvalidStatusForRefundConfirmationError(this._status)
    }

    this._status = PaymentStatus.REFUND_CONFIRMED
  }

  failRefund(): void {
    if (this._status === PaymentStatus.REFUND_FAILED) {
      return
    }

    if (
      this._status !== PaymentStatus.REFUND_REQUESTED
      && this._status !== PaymentStatus.REFUND_CONFIRMED
    ) {
      throw new InvalidStatusForRefundFailureError(this._status)
    }

    this._status = PaymentStatus.REFUND_FAILED
  }

  assignCheckoutId(checkoutId: string) {
    if (this._status !== PaymentStatus.REGISTERED) {
      throw new PaymentNotRegisteredError(this._status)
    }

    if (this.checkoutId !== null) {
      throw new CheckoutAlreadyAssignedError()
    }

    this._checkoutId = checkoutId
  }
}
