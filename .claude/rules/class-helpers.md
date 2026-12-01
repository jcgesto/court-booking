---
paths:
  - "src/**/*.ts"
---
# Class helpers

- A helper used only by one class is a private method of that class, even when it does not use `this`, as `toReservationUuid` and `toGatewayRefundStatus` in `StripePaymentGateway`. Do not write it as a function at module level next to the class:

  ```ts
  // No: a module-level function used only by the class below.
  const hashToken = (token: string): string =>
    createHash('sha256').update(token).digest('hex')

  // Yes: a private method of the class that uses it.
  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex')
  }
  ```

- Constants may stay at module level (`TOKEN_BYTES`, `CURRENCY`).
