import type { CourtUuid } from '../domain/court/court-uuid.type.js'
import { PaymentUuid } from '../domain/payment/payment-uuid.type.js'

/**
 * The lock key of a court. Every use case that modifies a court, and any other
 * aggregate changed in the same use case, takes it, so searching for this
 * function shows who does.
 */
export const courtLockKey = (uuid: CourtUuid): string => `court:${uuid}`

/**
 * The lock key of a payment. Every use case that modifies only a payment takes
 * it, so searching for this function shows who does.
 */
export const paymentLockKey = (uuid: PaymentUuid): string => `payment:${uuid}`
