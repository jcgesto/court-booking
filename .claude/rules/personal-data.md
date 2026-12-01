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
- Database errors are not logged as they are: neither the whole object nor `cause.message` nor `cause.detail`, because PostgreSQL's original error includes the query's values (for example, `Key (email)=(...) already exists.`). Log the error type, the SQLSTATE code (`cause.code`, for example `23505`) and, if it applies, the constraint name (`cause.constraint`). Details in `docs/database.md`.
- The customer manages their reservation (viewing or canceling it) with a secret token linked to it, which they receive in the link of the confirmation email. Customer endpoints never authorise with the reservation's id alone.
- In tests and fixtures, always use made-up data.
