---
paths:
  - "src/**/*spec.ts"
  - "test/**/*.ts"
---
# Tests

Testing strategy in `docs/architecture.md`, section "Testing strategy".

- When checking a thrown error, compare it with an instance built with the expected values: `toThrow(new ErrorClass(...))`. Vitest compares its class (`name`), its message and its properties, so it also checks the values that are only used to build the message. `toThrow(ErrorClass)` alone is not enough if the error takes values:

  ```ts
  expect(() =>
    reservation.ensureCanBeCanceled(afterDeadline, DEADLINE_IN_HOURS),
  ).toThrow(
    new CancellationDeadlinePassedError(
      afterDeadline,
      deadline,
      DEADLINE_IN_HOURS,
    ),
  )
  ```
