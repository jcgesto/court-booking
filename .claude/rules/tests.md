---
paths:
  - "src/**/*spec.ts"
  - "test/**/*.ts"
---
# Tests

Testing strategy in `docs/architecture.md`, section "Testing strategy".

- **Before writing or changing a test, read "Testing strategy" in `docs/architecture.md`**, even if you think you remember it.
- **One e2e per endpoint, with a single happy path.** Error paths, status codes and validation belong to the controller tests.
- **Controller tests check the HTTP contract** (validation, status codes, which use case is called and with what), with the use cases mocked. They do not test the translation of each error to its status: the filter's own test does.
- **Validation tests check that an input that does not match its schema is rejected**, not a particular field. Name them after the input as a whole (*should reject a body that does not match the schema*), never after the field used to break it (*should reject an invalid day*).
- **A test name says what goes in and what comes out**: the state or input the test prepares and the expected result or the specific error. It never describes how the data is loaded or a reason the test does not set up. ❌ *should reject a reservation that is not active or pending in the court* for a test that passes a uuid the court does not have; ✅ *should throw ReservationNotFoundError for a reservation uuid that is not in the court*.
- **Status codes are written with `HttpStatus`** from `@nestjs/common`, never as number literals: `.expect(HttpStatus.BAD_REQUEST)`, not `.expect(400)`. Test names do not carry the number either.
- **Use case tests stop at their ports.** External boundaries (payment gateway, email) are replaced behind their port, never one layer below (no mail transport, no Stripe client); what an adapter stores and how (a table, a hash) is checked in the adapter's own test.
- **Test behaviour, not configuration.** Do not read decorator metadata to check that a guard or a pipe is applied; check what the endpoint does with and without it.
- **A unit with branches of its own** (a guard, a mail class) gets its own unit test; the controller test keeps only what proves it is wired.
- **Unit tests of Nest injectables** (the rest is checked by oxlint):
  - Each dependency is a `createMock` in `providers`, created once next to `sut`; its default return values go in a `beforeEach`, because Vitest clears the calls before each test but not the return values.
  - A class that reads configuration gets `ConfigModule.forRoot({ isGlobal: true })` in `imports`.
  - Domain classes, and classes Nest does not inject (a mail class, a logger, an exception filter), are built with `new`.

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
