export enum CheckoutExpirationResult {
  /**
   * Used when the checkout was expired succesfully
   */
  EXPIRATION_COMPLETED = 'EXPIRATION_COMPLETED',
  /**
   * The checkout was already expired when trying to expire it
   */
  ALREADY_EXPIRED = 'ALREADY_EXPIRED',
  /**
   * The checkout was completed by the client before it could be expired
   */
  ALREADY_PAID = 'ALREADY_PAID',
}
