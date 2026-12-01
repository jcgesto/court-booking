import type { CourtUuid } from '../domain/court/court-uuid.type.js'

/**
 * The lock key of a court. Every use case that modifies a court, or a payment
 * of one of its reservations (the court of the payment's reservation), takes
 * it, so searching for this function shows who does.
 */
export const courtLockKey = (uuid: CourtUuid): string => `court:${uuid}`
