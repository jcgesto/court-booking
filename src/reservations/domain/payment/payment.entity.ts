import { newUuid } from '../../../shared/domain/uuid.type.js'
import { NegativeAmountError } from './negative-amount.error.js'
import { PaymentStatus } from './payment-status.enum.js'
import { PaymentUuid } from './payment-uuid.type.js'

export class Payment {
  private constructor(
    readonly uuid: PaymentUuid,
    readonly amount: number,
    readonly status: PaymentStatus,
  ) {}

  static create(amount: number) {
    if (amount < 0) {
      throw new NegativeAmountError()
    }

    return new Payment(newUuid<PaymentUuid>(), amount, PaymentStatus.REGISTERED)
  }

  static restore(uuid: PaymentUuid, amount: number, status: PaymentStatus) {
    if (amount < 0) {
      throw new NegativeAmountError()
    }

    return new Payment(uuid, amount, status)
  }
}
