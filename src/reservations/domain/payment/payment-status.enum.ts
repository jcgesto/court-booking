export enum PaymentStatus {
  /** Created with its reservation; nothing has been charged yet. */
  REGISTERED = 'REGISTERED',
  /** The amount has been charged. */
  COMPLETED = 'COMPLETED',
  /** A refund of the charged amount has been requested and is not confirmed yet. */
  REFUND_REQUESTED = 'REFUND_REQUESTED',
  /** The payment gateway has sent the refund; it can still fail later. */
  REFUND_CONFIRMED = 'REFUND_CONFIRMED',
  /** The refund failed; the amount has to be returned some other way. */
  REFUND_FAILED = 'REFUND_FAILED',
  /** Its reservation expired before it was paid; nothing was charged. */
  EXPIRED = 'EXPIRED',
}
