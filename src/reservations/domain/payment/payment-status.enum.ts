export enum PaymentStatus {
  /**
   * Initial status of a payment related to a reservation
   */
  REGISTERED = 'REGISTERED',
  /**
   * Payment completed
   */
  COMPLETED = 'COMPLETED',
  REFUND_REQUESTED = 'REFUND_REQUESTED',
  REFUND_CONFIRMED = 'REFUND_CONFIRMED',
  EXPIRED = 'EXPIRED',
}
