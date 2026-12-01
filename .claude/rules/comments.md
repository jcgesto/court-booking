---
paths:
  - "src/**/*.ts"
  - "test/**/*.ts"
---
# Comments

- Write a comment only if it says something the code cannot say: why something that is not obvious is done, a constraint from outside (from Stripe, from PostgreSQL, from a regulation), or a TODO with what is missing and when. If it repeats what a name, a value or the type already says, do not write it:

  ```ts
  // No: it repeats the constant's name and its value.
  const DEADLINE_IN_HOURS_BY_REQUESTER = {
    // Up to 24 hours before the reservation starts.
    [CancellationRequester.CUSTOMER]: 24,
  }
  ```

- Before explaining something with a comment, try saying it with a better name.
- A method's JSDoc first says what it does, then the `@param` lines that need explaining, as in `Reservation` (`reservation.entity.ts`). Never a lone note about a single parameter.
- Tests have no comments explaining the test: its name explains it.
