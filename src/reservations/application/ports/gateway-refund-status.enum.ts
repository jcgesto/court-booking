/** Status of a refund in the payment gateway. */
export enum GatewayRefundStatus {
  /** Accepted, but not sent to the customer's bank or card issuer yet. */
  PENDING = 'PENDING',
  /** Sent to the customer's bank or card issuer. It can still fail later. */
  SUCCEEDED = 'SUCCEEDED',
  /** Rejected after being accepted: the money is back in our gateway balance. */
  FAILED = 'FAILED',
}
