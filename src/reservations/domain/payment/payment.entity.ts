import { newUuid } from '../../../shared/domain/uuid.type.js'
import { InvalidStatusForExpirationError } from './invalid-status-for-expiration.error.js'
import { InvalidStatusForCompletionError } from './invalid-status-for-completion.error.js'
import { NegativeAmountError } from './negative-amount.error.js'
import { PaymentNotRegisteredError } from './payment-not-registered.error.js'
import { CheckoutAlreadyAssignedError } from './checkout-already-assigned.error.js'
import { PaymentStatus } from './payment-status.enum.js'
import { PaymentUuid } from './payment-uuid.type.js'

export class Payment {
  private constructor(
    readonly uuid: PaymentUuid,
    readonly amount: number,
    private _status: PaymentStatus,
    private _checkoutId: string | null,
    private _gatewayPaymentId: string | null,
  ) {}

  static create(amount: number) {
    if (amount < 0) {
      throw new NegativeAmountError()
    }

    return new Payment(
      newUuid<PaymentUuid>(),
      amount,
      PaymentStatus.REGISTERED,
      null,
      null,
    )
  }

  static restore(
    uuid: PaymentUuid,
    amount: number,
    status: PaymentStatus,
    checkoutId: string | null,
    gatewayPaymentId: string | null,
  ) {
    if (amount < 0) {
      throw new NegativeAmountError()
    }

    return new Payment(uuid, amount, status, checkoutId, gatewayPaymentId)
  }

  get status(): PaymentStatus {
    return this._status
  }

  /**
   * The payment gateway's id for the page where the customer pays (with
   * Stripe, a Checkout Session id). Null until the payment is started. It is
   * what expires the payment page when the court's hold ends.
   */
  get checkoutId(): string | null {
    return this._checkoutId
  }

  /**
   * The payment gateway's id for the payment itself (with Stripe, a
   * PaymentIntent id), as opposed to the page where it is paid. Null until it
   * is known. Refunds are made against it.
   */
  get gatewayPaymentId(): string | null {
    return this._gatewayPaymentId
  }

  expire(): void {
    if (this.status !== PaymentStatus.REGISTERED) {
      throw new InvalidStatusForExpirationError(this.status)
    }

    this._status = PaymentStatus.EXPIRED
  }

  complete(): void {
    if (this._status === PaymentStatus.COMPLETED) {
      return
    }

    if (this.status !== PaymentStatus.REGISTERED) {
      throw new InvalidStatusForCompletionError(this.status)
    }

    this._status = PaymentStatus.COMPLETED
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
