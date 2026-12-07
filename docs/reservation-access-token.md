# Reservation access token

How a customer, who has no account, is allowed to manage their reservation (view it or cancel it). The requirement comes from "Reservation without registration" in `docs/privacy.md`: knowing a reservation's id must not be enough.

## The token

- **A random secret per reservation**: 32 bytes from `randomBytes` (`node:crypto`), encoded as base64url, about 43 characters. It is not a uuid: a uuid is not meant to be secret and carries fewer random bits.
- **Only its hash is stored**: `createHash('sha256').update(token).digest('hex')`. The token in clear exists only in memory while it is issued, and then only in the customer's email.
- **Checking it** means hashing the token received and comparing it with the stored hash. The hash is never accepted as a credential: sending the stored hash gives the hash of the hash, which does not match.

### Why a plain SHA-256, with no key

- SHA-256 is one-way: the only way back from a hash is trying candidates, and with 256 random bits there are 2²⁵⁶ of them. Reading the database does not give the tokens.
- That is also why it needs no salt nor a slow algorithm (bcrypt, argon2): those are for passwords, which are short and guessable.
- **Discarded: an HMAC with a secret key ("pepper").** It only helps if the database leaks and the key does not; with 256-bit tokens it adds nothing, and it is one more secret to manage.
- **Discarded: signed tokens with nothing stored** (an HMAC of the reservation's id, or a JWT). They save the table, but a single token cannot be revoked without changing the key (which invalidates all of them), a leaked key lets anyone forge a token for any reservation, and the expiry has to travel inside the token.

## One token per reservation

Table `reservation_access_token`:

| Column | |
| --- | --- |
| `reservation_uuid` | Primary key, and foreign key to `reservation` |
| `token_hash` | SHA-256 of the token, unique |
| `created_at` | When it was issued |

- **Issuing is an upsert**: a new token replaces the reservation's previous hash, so the previous token stops working by itself. There is no status column and nothing to clean up.
- **Resending the link is also how a leaked link is revoked**: the token cannot be sent again (only its hash is kept), so a new one is issued and replaces it.

## When it is issued and how it reaches the customer

- **When the payment is confirmed**, in the same step that sends the confirmation email: the token is generated, its hash stored and the token sent, and then it is gone. Only when the payment actually activates the reservation (`activateReservation` says so): a repeated payment event finds it already active, and neither issues a new token nor sends a second email. It cannot be issued when the reservation is made, because the email is sent later, when the payment webhook arrives, and by then the token in clear would be lost.
- **In the email**, the token goes in the fragment of the link to manage the reservation: `{FRONTEND_BASE_URL}/court/{courtUuid}/reservation/{reservationUuid}#token=…`. A fragment is not sent to the server, so it ends up neither in access logs nor in the `Referer` header.
- **In every request**, the frontend sends it in a header, `X-Reservation-Token`. Never in the path or the query, and never in the URLs that go through Stripe (`success_url`), which Stripe keeps in its records.

## How it is checked

- **A Nest guard** on the customer endpoints reads the header and verifies the token against the reservation in the path before the use case runs.
- **A missing or wrong token answers 404**, not 403, so that the answer does not reveal whether the reservation exists.

## How it is modelled

- **It is not part of the domain.** No rule of reserving courts uses it. The rule "only whoever made the reservation can cancel it" could be a domain rule; how we check who is asking is not. If the token were replaced by a sign-in, the domain would not change.
- **It belongs to a generic subdomain**, identity and access, which every system has and which is not the business (Evans' core, supporting and generic subdomains; Vernon models it as its own "Identity and Access" context). The payment gateway is the same case.
- **Inside this context it is an application concern**: application services coordinate the use cases and what surrounds them without being business rules, security included. It is an outbound port, like `PaymentGateway` or `LockManager`:

```ts
/** Port that defines how the secret tokens that let a customer manage their reservation are issued and checked. */
export abstract class ReservationAccessTokenStore {
  /** Creates a token for the reservation, stores only its hash and returns the token in clear. */
  abstract issue(reservationUuid: ReservationUuid): Promise<string>
  /** Whether the token belongs to the reservation. */
  abstract verify(reservationUuid: ReservationUuid, token: string): Promise<boolean>
}
```

- **Its adapter** (`DrizzleReservationAccessTokenStore`) generates the token, hashes it and reads and writes the table.

## Later

- **Expiry**: the token could stop working once the reservation is over, checked against the reservation itself when verifying, with no new column.
- **Resending the link** when the customer loses it, asked for with their email.
- **Limiting attempts** with `@nestjs/throttler`. With 256 bits there is no brute force to stop, but it is cheap.
- **Canceling a reservation keeps its token**, so the customer can still see it and the state of the refund.

## Decisions

- **The token is delivered in the confirmation email.** The payment completed use case issues it and passes it to `CustomerNotificationGateway.sendReservationConfirmed` (see "Steps" in `docs/reservation-flow.md`). There is no production mail transport yet, so in development the email is written to `var/mail` (see "Emails to the customer" in `docs/privacy.md`).
- **The guard is `ReservationAccessTokenGuard`** (`presentation/http`), on the customer endpoints that show a reservation and cancel it. It validates the route's `reservationUuid` itself before calling `verify`, because guards run before the route's pipes. It both authenticates and authorises, since a token per reservation is both: when administrators sign in, the request's requester would be resolved by guards and authorised by the use case (see [issue #6](https://github.com/jcgesto/court-booking/issues/6), "Authenticate administrators and log their actions").
- **The port's file suffix is `.store.ts`**: something that stores and checks values without being the repository of an aggregate (see "File names" in `docs/architecture.md`).
