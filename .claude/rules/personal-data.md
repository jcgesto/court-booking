---
paths:
  - "src/**/*.ts"
  - "test/**/*.ts"
---

# Personal data

Context and reasons in `docs/privacy.md`.

- The customer's only personal data are: name, email, phone (required) and the date and time of the declaration of being of age. Do not add a new personal field without first justifying it in `docs/privacy.md` and asking me.
- Personal data live only in the customer entity. Reservations reference the customer's id; they never copy their name, email or phone.
- Only the `bookingId` goes in Stripe's `metadata`. Never personal data.
- Neither logs, nor error messages, nor exceptions carry personal data. From Stripe events log only ids and types (`event.id`, `event.type`, session or payment ids), never the whole event or `event.data.object`.
- Errors are logged whole, through Nest's `Logger`, as a parameter or inside an object (`{ reservationUuid, error }`). `SafeConsoleLogger` (`src/shared/infrastructure/logging/safe-console.logger.ts`) keeps from each one only what carries no personal data: from a database error, the SQL without values and the SQLSTATE code, constraint and table of its `cause`, never `cause.message` or `cause.detail`, which include the query's values (`Key (email)=(...) already exists.`). Details in `docs/database.md`.
- Never turn an error into text before logging it (`` `${error.message}` ``, `error.stack`, `JSON.stringify(error)`): the logger only sanitizes the `Error` objects it receives. Never use `console`; oxlint rejects it.
- The customer manages their reservation (viewing or canceling it) with a secret token linked to it, which they receive in the link of the confirmation email. Customer endpoints never authorise with the reservation's id alone.
- In tests and fixtures, always use made-up data.
