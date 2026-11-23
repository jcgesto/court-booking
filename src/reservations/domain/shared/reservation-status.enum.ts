export enum ReservationStatus {
  /**
   * The reservation has been successfully registered but the payment has not been confirmed yet.
   */
  PENDING = 'PENDING',
  /**
   * The reservation has been successfully registered and the payment has been confirmed.
   */
  ACTIVE = 'ACTIVE',
  /**
   * The reservation has been registered, payed and fulfilled on the scheduled date and time.
   */
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
  EXPIRED = 'EXPIRED',
}
