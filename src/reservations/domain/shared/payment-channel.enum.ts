export enum PaymentChannel {
  /** The customer pays through the payment gateway when making the reservation. */
  ONLINE = 'ONLINE',
  /** The customer pays the club at the desk; the platform charges nothing and holds no payment with the gateway. */
  DESK = 'DESK',
}
