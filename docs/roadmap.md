# Roadmap

Pending work, grouped by priority. Each item summarises the analysis behind it and the options considered, so it can be picked up without repeating the discussion.

- **High**: blocks other work or leaves the system in a wrong state.
- **Medium**: does not break anything today, but should be done before the work it protects grows.
- **Low**: improvements with no urgency.

Independently of its priority, an item tagged **`[blocks production]`** must be done before the application goes to production. To list them, search for the tag.

## High

### Log errors without personal data (`toLoggableError`) `[blocks production]`

**Problem.** `ReservationExpirationUseCase` logs each failed expiration with the whole error object (`{ ...expiredReservation, error }`). When the error comes from the database, serialising it includes its `cause`, which can carry personal data. Every use case that logs errors will face the same choice, and today each would solve it its own way.

**What each kind of error carries.** Inside the expiration use case an error can come from:

- **The database** (`findByUuid`, `save`, the lock in `withLock`). This is where the risk is. As verified in "Verified behaviour" in `docs/database.md`:
  - the top-level `DrizzleQueryError` is safe: its message has the SQL with placeholders and no values, its `stack` has none either, and `params` is empty;
  - the original PostgreSQL error in `error.cause` can include values: in `message` when a type is not valid (`invalid input syntax for type integer: "<value>"`) and in `detail` when a unique constraint is violated (`Key (email)=(<value>) already exists.`);
  - saving a court also upserts its customers (name, email, phone), so a failed save is exactly the case where `detail` carries personal data.
- **Stripe** (`expireCheckout`). Low risk: expiring and retrieving a session should not return customer data. But the SDK error keeps the raw response (`raw`) and the headers, and what they contain in every case has not been checked.
- **The domain** (`CourtNotFoundError`, `ReservationNotFoundError`, `ReservationOverlapError`…). Safe: their messages are written by the project, and `.claude/rules/personal-data.md` forbids personal data in them.
- **Anything else** (a `TypeError`, for example). It carries no query data, but its content is not known in advance.

**What is enough to debug.**

- Always: the ids of what was being processed (for the expiration, `reservationUuid`, `courtUuid` and `checkoutId`) and the error's name.
- Database: the `DrizzleQueryError` message (the SQL without values) and, from `cause`, only `code` (SQLSTATE, for example `23505`, or `55P03` when `lock_timeout` runs out), `constraint` and `table`.
- Stripe: `type`, `code`, `statusCode` and `requestId`. The `requestId` finds the full request in the Stripe Dashboard without its data going through the logs.
- Domain: name and message.
- The `stack` of the top-level error, never anything from `cause`.

**Proposal.** A shared function, `toLoggableError(error)`, that turns any error into an object safe to log, with one branch per kind of error above. It would be the single place where the privacy rule for logs lives, and it would be tested with made-up data for each branch, including a PostgreSQL error whose `detail` carries a value that must not appear in the output. Where it lives (`shared/`, or `src/database/` for the database branch) is to be decided.

**Done when** the function exists with its tests, every place in the code that logs a whole error object has been reviewed and uses it instead, and `.claude/rules/personal-data.md` says to log errors through it.

### Authorise customers with the reservation's secret token `[blocks production]`

**Problem.** The customer endpoint that cancels a reservation (`POST /court/:courtUuid/reservation/:reservationUuid/cancellation`) authorises with the reservation's id alone. "Reservation without registration" in `docs/privacy.md` and `.claude/rules/personal-data.md` forbid it: anyone who knows or guesses a reservation's id could cancel someone else's reservation, and trigger its refund. The endpoint goes ahead without it for now, so that the rest of the flow can be built and tested.

**What is done.** The secret token that `docs/privacy.md` describes exists, as `docs/reservation-access-token.md` designs it: it is issued when the payment activates the reservation and sent in the link of the confirmation email. `ReservationAccessTokenGuard` requires it on the customer endpoint that cancels a reservation, and answers 404 when it is missing or wrong.

**What is needed.** A production mail transport, without which no customer receives the token. Every new customer endpoint that reads or changes a reservation takes the same guard.

**Done when** the confirmation email reaches customers in production.

### Authenticate administrators and log their actions `[blocks production]`

**Problem.** The administration endpoints (`/admin/court`: creating courts and canceling reservations) are not protected, so anyone can call them, and canceling one triggers a refund. "Administrators" in `docs/privacy.md` says they are protected by authentication and that their actions are logged: who, what and when, with ids and without personal data.

**What is needed.** An authentication system for administrators, which does not exist yet and is not going to be built for now: who an administrator is, how they sign in (Nest has `@nestjs/authentication` and `@nestjs/authorization`, see `AGENTS.md`), and a guard on every `/admin` endpoint. Then the log of their actions.

**Separate who asks from whether they may.** The customer's guard authenticates and authorises at once, because a token per reservation is both. With administrators, guards would only resolve who is asking (the holder of reservation X, an administrator of club Y, the platform administrator) and leave it on the request; the use case would receive that requester instead of today's `CancellationRequester` and decide whether they may act and with which deadline. The authorisation rules would then live in the application and be tested there, as `@nestjs/authorization` proposes with its policies.

**Done when** every `/admin` endpoint refuses an unauthenticated request, each administration action is logged as `docs/privacy.md` says, and the tests cover both.

### Show the courts and their free slots

**Problem.** The API has no read endpoint. A customer cannot list the courts (name, sport, price per slot, opening hours) nor see which slots of a court are free on a day. To reserve today they must already know the court's uuid and guess a free slot; a wrong guess only shows up as the overlap error.

**What is needed.**

- A public endpoint that lists the courts with what a customer needs to choose one.
- A public endpoint that returns the free slots of a court on a day, from its opening hours for that weekday minus its active and pending reservations (a pending reservation holds the court while it is paid, see `docs/reservation-flow.md`).
- They expose no customer data and no reservation ids: only which slots are taken.

**Open questions.** Whether the free slots are returned slot by slot (half an hour) or as free ranges; whether past slots of today are left out; how many days ahead a customer may look.

**Done when** a customer can list the courts and see the free slots of one on a day through the API, with their tests.

### Notify the customer of every change to their reservation

**Problem.** The only email is the confirmation. The customer is not told when their reservation is canceled (above all when the club cancels it), how its refund ends, or when the payment window runs out and the reservation expires.

**What is needed.** New methods on `CustomerNotificationGateway`, each with its mail, sent from the use case where the change happens:

- reservation canceled, by the customer or by the club, with what is refunded;
- refund confirmed and refund failed (`HandleRefundUpdatedUseCase`);
- payment window expired (`ReservationExpirationUseCase`).

A reminder before the reservation starts is optional: it needs a scheduled job of its own.

**Related.** "Send emails through a transactional outbox": every new email has the same choice of when to send it that the confirmation has.

**Done when** each change above sends its email, the use case tests check the call to the port, and `docs/reservation-flow.md` and `docs/refund-flow.md` describe them.

## Medium

### Make the court's reservations private

**Problem.** `Court.activeAndPendingReservations` is a public `readonly Reservation[]`. `readonly` only stops the property being reassigned: code outside the aggregate can still `push` or `splice` the array, and can call any method of a reservation (or of its payment) directly, without going through the court. Nothing in the compiler or the lint stops it; going through the root is only a convention.

**Why it matters.** The aggregate is the consistency boundary, and only the root sees the whole, so only the root can enforce the rules over it (see "Entities and value objects" in `docs/architecture.md`). Changing a reservation directly breaks nothing today, because its methods only touch its own state. It will once there are rules across reservations (a waiting list, limits per customer) or domain events raised by the root: a change made on the child skips them silently. The lock and the save already work per aggregate (`court:<uuid>`, saving the whole court), so operations should enter through the court too.

**What the literature says.**

- Microsoft's .NET microservices guide (Order / OrderItem, eShopOnContainers): the child collection is a private field exposed as a read-only collection (`IReadOnlyCollection<OrderItem>`), additions go through a root method (`AddOrderItem`), and `myOrder.OrderItems.Add(...)` is marked as wrong. It does not prevent outside code from calling the child entity's own methods: that part is left to convention. Verified against the guide.
- Eric Evans (*Domain-Driven Design*, *DDD Reference*): outside objects may only hold references to the root; the root may pass references to internal entities for use within a single operation only; every invariant of the aggregate must hold when a change is committed. Quoted from memory, not checked against the text.
- Vaughn Vernon (*Implementing Domain-Driven Design*): ties aggregates to the Law of Demeter and *tell, don't ask*: clients ask the root for the operation instead of navigating to its children. Quoted from memory.
- Making child entities unreachable is not required by any of them. How far it can be enforced depends on the language: package-private in Java, `internal` in C#. TypeScript has neither.

**Options.**

1. **Private collection, read-only from outside** (what Microsoft's guide does). The array becomes a private field and the court exposes it as `ReadonlyArray<Reservation>`. Outside code can no longer add or remove reservations; it can still call `reservation.expire()` on an element, which stays a convention. Small change: readers of the property keep working.
2. **Option 1 plus a read-only view type.** The court keeps `Reservation` internally and exposes its reservations as an interface with their data (uuid, times, status, customer, payment) and no state-changing methods; the same for the payment inside it. `tsc` then rejects `court.reservations[0].expire()`. Cost: tests that change a reservation directly have to go through court methods or build the reservation already in the state they need (for example, the repository test that cancels a reservation and saves again); the mapper has to read through the view or get the full entity in another way.
3. **A lint rule** forbidding calls to reservation methods outside `domain/court/`. Ruled out for now: hard to express with `no-restricted-syntax` without type information, and fragile.

**Decision.** Pending.

**Done when** the agreed rule or convention is written in "Entities and value objects" in `docs/architecture.md` (and its `.es.md` twin), whichever option is chosen, including keeping it as a convention only: that the children of an aggregate change only through the root, and how the code enforces it, if it does.

### Save test data with payments in integration tests

**Problem.** Since `Payment` became its own aggregate, saving a court no longer saves the payments of its reservations. Every reservation has a payment in production, and some queries count on it (`DrizzleExpiredReservationsQuery` starts from the payments, so it does not see a reservation without one), so an integration test that needs real reservations has to save the court and then one payment per reservation, in that order because of the foreign key. Two things go wrong:

- **Duplicated code.** `drizzle-expired-reservations.query.int-spec.ts` does it with a local helper (`saveCourtWithPayments`), and the use case integration tests repeat it with their own (`saveReservationWithPayment` in the payment webhook and cancellation tests, `saveExpiredReservation` in the expiration test), as does the payment webhook e2e test, inline.
- **A fragmented arrange.** The test data is no longer described in one place: the court and its reservations are built with the builder, the court is saved, and the payments are built and saved apart, in a loop over the reservations, so what each reservation's payment looks like is far from the reservation it belongs to.

**Options.**

1. **A save method on the builders**, for example `buildCourt().withReservation().saveWithPayments(transactions)`. The most convenient to write. Discarded for now: the builders are also used by the domain unit tests, which would load Drizzle without using it; the call needs the connection anyway; and `CourtBuilder` would create and save payments, which no longer belong to `Court`.
2. **A seeding function apart from the builders**, `saveCourtWithPayments(transactions, court, paymentOptions)`, in a module only for integration tests (`<context>/testing/`, with a new `.seed.ts` suffix). It saves through the real repositories, so the data goes through the mappers as in production. Every reservation of the court gets a payment with the same options.
3. **Option 2 plus per-reservation payment options in the builder** (proposed). The builder stays pure: `withReservation(reservationOptions, paymentOptions)` and `buildWithPayments()` return the court and one `Payment` per reservation, already linked by `reservationUuid`, built in memory. A one-line function in the `.seed.ts` module saves them, court first. Each reservation can have its own payment, described next to it as with the old `withPayment`, so it solves both problems; option 2 only solves the duplication.

**Decision.** Pending.

**Done when** the chosen helper exists, the integration tests that need reservations with payments use it, and the `.seed.ts` suffix (if adopted) has its row in "File names" in `docs/architecture.md` (and its `.es.md` twin).

### Store the payment gateway events we receive

**Problem.** Stripe events carry much more than we model: the Refund's `failure_reason` and `failure_balance_transaction`, the reference number to trace a refund, and so on. Today only what decides the action is kept, and only as the payment's state. When something goes wrong (a refund that fails weeks later, events that arrive late, out of order or more than once), there is no record of what arrived, and Stripe's events API only keeps the last 30 days. With the refund webhooks, the same event can also be retried by Stripe and must not be applied twice.

**Proposal.** A table with one row per event received, whatever its type, whether it was processed or not:

- `event_id`, unique: it also stops the same event from being processed twice.
- `type`, and Stripe's `created` next to our `received_at`, since the two do not always match.
- `reservation_uuid` and `payment_uuid`, both optional: an event we cannot match (a refund made by hand in the Dashboard, a `bookingId` that is not valid) is recorded too, and is the one most worth looking at.
- `payload`: the whole event as received, so nothing has to be parsed to keep it, and fields we do not model today can be read later.
- `result`: what we did with it (applied, ignored, not found, failed).

It is saved in the same transaction as the changes the event causes, so the record always matches the state.

**What it changes in `docs/privacy.md`.** The payload of `checkout.session.completed` carries the customer's name, email, phone and sometimes address (`customer_details`). Storing it is allowed, but it goes against two decisions in that document, which would have to change: personal data living only in the customer entity ("Where personal data lives"), and only the fields in its table being kept ("Rules for the code", minimisation). For it to stay right:

- **Erasure**: when a customer asks to be erased, the payloads of their events are anonymised or deleted too. They are found by `reservation_uuid`.
- **Retention**: how long events are kept, to be decided together with the retention period for reservations (still pending in `docs/privacy.md`).
- **Logs**: unchanged. The payload is stored, never logged.

**Relation to `docs/refund-flow.md`.** It covers the part of the pending decision on recording the payment's state changes that comes from events, and the `event.id` to avoid processing an event twice. The changes made by our own use cases (the `REFUND_REQUESTED` of the cancellation) are not events and stay out.

**Decision.** Pending. To be done with the refund webhooks, which is when deduplication is first needed.

**Done when** the table and its migration exist, the webhook saves every event it receives with its result, a repeated event is not applied twice, and `docs/privacy.md` (and its `.es.md` twin) records the payloads as a place with personal data, with their erasure and retention.

### Let the club reserve a court without payment

**Goal.** Let the club take a court for itself (maintenance, classes, tournaments) or for someone who pays at the desk, from the administration side and without going through Stripe.

**What is needed.** An `/admin` endpoint that creates a reservation with no payment, active from the start, and an optional subject on the reservation that says what it is for. It follows the same opening hours and overlap rules as any reservation.

**Open questions.**

- Whether a club reservation has a customer: today every reservation has one.
- The subject is free text, so it may end up holding personal data (a name, a phone). It has to be justified in `docs/privacy.md` before it is added, as `.claude/rules/personal-data.md` requires.
- How the club cancels it: without a refund, and without the customer's deadline.

**Done when** the club can reserve a slot without payment, with or without a subject, the reservation blocks the slot like any other, and the tests cover it.

### Manage the courts

**Problem.** A court can only be created. The club cannot change its price per slot or its opening hours, nor take it out of service.

**What is needed.** `/admin` endpoints to edit a court's price and opening hours, and to deactivate it (it stops accepting reservations) or delete it.

**Open questions.**

- Whether a new price applies to new reservations only. A pending reservation already has the amount of its payment.
- What happens to existing reservations that fall outside new opening hours.
- Deactivate or delete: a court with reservations, past or future, probably cannot be deleted without losing their history.

**Done when** the club can edit a court's price and hours and take it out of service, the answers to the questions above are written down, and the tests cover it.

## Low

### Support discount codes

**Goal.** Let customers pay less with a discount code, for example a promotion or a voucher from the club.

**Decision: discounts live in Stripe.** Coupons and promotion codes are created and managed in Stripe, not modelled in our domain. Why:

- Checkout already supports them, with the limits we would otherwise build ourselves: percentage or fixed amount, total number of uses, validity dates, minimum amount.
- Invoices are issued by the invoicing software from Stripe's data, not from our reservations (see "Taxes and invoicing" in `docs/payments.md`), so a discount applied in Stripe reaches the invoice with no work on our side.
- Cost accepted: more dependence on Stripe (vendor lock-in), and only the restrictions Stripe offers can be expressed. A rule such as "only on weekday mornings" could not be.

**How it works in Stripe** (checked against "Add discounts", `/payments/checkout/discounts`):

- **Coupon**: the discount itself, `percent_off` or `amount_off` (with `currency`), with optional `max_redemptions` (uses across all customers), `redeem_by` (last date to apply it) and `applies_to` (eligible products). `duration` only applies to subscriptions.
- **Promotion code**: the code the customer types (for example `VERANO10`), pointing to a coupon; several codes can point to the same coupon. It adds its own restrictions: one customer, first purchase only, minimum amount, expiry date (`expires_at`, not later than the coupon's). It is case-insensitive, and two active codes redeemable by any customer cannot share the same text. It is disabled with `active: false`.
- Both can be created in the Dashboard (Products → Coupons) or through the API.
- In a Checkout Session, either we apply a discount when creating it (`discounts: [{ coupon }]` or `[{ promotion_code }]`), or the customer types a code on Stripe's page (`allow_promotion_codes: true`). The second one is what this decision implies: the discount is only known when the payment completes.

**What changes in our system.**

- **The amount charged is read from the payment webhook.** When the reservation is made we know the price; what was charged is only known in `checkout.session.completed` (`session.amount_total`). The payment keeps both: the price at reservation time (`amount`) and a new `amountCharged`, set when the payment completes. What can be refunded is the amount charged (see `docs/refund-flow.md`).
- **Which discount was used** is recorded with the payment, read from the same event.
- **No special case for a price of 0 in the reserve use case.** Skipping Stripe when the amount is 0 and confirming the reservation at once was considered and discarded: with discounts in Stripe, a total of 0 is only known after the customer types the code, so every reservation goes through Checkout. Checkout accepts orders of 0 ("No-cost orders", `/payments/checkout/no-cost-orders`): it does not collect a payment method and creates no PaymentIntent.

**Checked in the sandbox** (2026-11-25): a €15 session with our VAT rate and a 100% coupon, completed on Stripe's page, then the session and its `checkout.session.completed` event read back. Both carry the same values:

- **A total of 0 arrives as `paid`.** `status: "complete"`, `payment_status: "paid"` (not `no_payment_required`) and `payment_intent: null`. The Stripe adapter accepts it, and the reservation is activated with a null `gatewayPaymentId`. A refund of such a payment must not call Stripe.
- **Where the session carries the discount.** `amount_subtotal` (1500, before the discount), `amount_total` (0, what is charged), `total_details.amount_discount` (1500) and `discounts` (`[{ coupon: "<id>", promotion_code: null }]`). Nothing has to be expanded, in the session or in the event.
- **No Customer was created** (`customer: null`), although "No-cost orders" says one is created when `customer` is not set.

**Still to check in the sandbox.**

- **VAT with a partial discount.** With a 100% coupon the tax was 0 (`total_details.amount_tax: 0`, and the page showed the 21% inclusive VAT at €0.00), which fits a breakdown over the discounted total but does not prove it. To confirm with, for example, a 20% coupon.
- **A code that brings the total between 0 and 0.50 €.** Stripe's minimum charge in euros is 0.50 € (`/currencies`, "Minimum and maximum charge amounts"; below it the API answers `amount_too_small`). Whether Stripe refuses to apply such a code or fails at payment is not known.

**Related, not caused by discounts.** A court whose price per slot gives a total between 0 and 0.50 € can never be paid: creating the session most likely fails with `amount_too_small` (not checked) and the customer sees "try again" (step 2 in `docs/reservation-flow.md`). To decide: reject such prices when configuring the court, or answer with a clear error.

**Open questions.**

- **Codes per customer or for first purchases** need a Customer object in Stripe with the customer's data. Today no Customer is created. If they are wanted, it must be justified first in `docs/privacy.md`. "No-cost orders" says a no-cost order creates a Customer automatically, but the sandbox check above created none.
- **`applies_to`** limits a coupon to product ids, but each session creates its product inline (`price_data.product_data`), most likely a new one every time (not checked). Limiting coupons to courts would need fixed products in Stripe.
- **Who creates the codes.** From the Dashboard, the club's staff, with no code of ours. Through the API, the restricted key needs permission on Coupons and Promotion Codes, which it does not have today (see "Restricted key `court-booking-local`" in `docs/payments.md`).

**Done when** the sandbox checks above are answered, the checkout offers promotion codes, the payment stores the amount charged and the discount used from the payment webhook, sessions with a total of 0 activate their reservation, and `docs/payments.md` and `docs/reservation-flow.md` describe it.

### Review that test names say clearly what is being tested

**Problem.** Some test names describe something other than what the test sets up. In `court.entity.spec.ts`, two tests were named *should reject a reservation that is not active or pending in the court*: the name speaks of statuses, but the test passes a uuid the court does not have. The wording came from how the repository loads reservations, not from the test. Next to the reservation test that rejects the statuses that cannot expire, the two looked like they tested the same thing. Both have been renamed; the rest of the tests have not been reviewed.

**Criterion.** The name says what goes in (the state or input the test prepares) and what comes out (the expected result or the specific error). It does not describe how the data is loaded or other details the test does not set up.

**Done when** every test name in `src/` (`*.spec.ts`, `*.int-spec.ts`, `*.e2e-spec.ts`) has been reviewed against the criterion and the misleading ones renamed. Whether to also write the criterion down as a rule (in "Testing strategy" in `docs/architecture.md` or in `.claude/rules/`) is to be decided.

### Replace hardcoded HTTP status codes with `HttpStatus`

**Problem.** The controllers write status codes as numbers: `@HttpCode(201)` in `admin-court.controller.ts` and `court.controller.ts`, `@HttpCode(200)` in `stripe-webhook.controller.ts`. A number does not say what it means, and `reservations.http-status.ts` already uses the named constants, so today there are two styles.

**Proposal.** Use the `HttpStatus` enum from `@nestjs/common`, which is already installed and in use (`HttpStatus.OK`, `HttpStatus.CREATED`…). No new package is needed. Nest answers 201 by default for `POST`, so on the `POST` endpoints `@HttpCode(201)` could also be removed instead of rewritten.

**Decisions.**

- **The tests are included.** Today 7 test files check statuses as numbers (`.expect(201)`, `.expect(400)`…); they become `.expect(HttpStatus.CREATED)`, `.expect(HttpStatus.BAD_REQUEST)`…
- **Test names do not carry the number either.** *should answer 400…* names the status through the enum. Detail to settle when doing it: `HttpStatus` is a numeric enum, so `` `${HttpStatus.BAD_REQUEST}` `` reads well in the source but still prints `400` in the test output. To print `BAD_REQUEST`, use the reverse mapping, `` `${HttpStatus[HttpStatus.BAD_REQUEST]}` ``, or write the name in the string.
- **A lint rule keeps the style from coming back**: it rejects a number literal in `@HttpCode(…)` and in the tests' `.expect(…)`. Whether oxlint 1.93 supports `no-restricted-syntax`, which this item first suggested, has not been verified: it is not used anywhere in `.oxlintrc.json`. The project already has its own oxlint plugin (`tools/oxlint/architecture.plugin.js`, the `value-object-extends-base` rule), so the rule can go there.

**Done when** no controller in `src/` passes a number literal to `@HttpCode`, no test checks a status or names it by its number, and the lint rule rejects both, with a test file that proves it.

### Support partial refunds

**Goal.** Refund only part of what was charged, for example a cancellation policy that keeps a fee, or a club that gives back part of a reservation it could not fully provide. Today every refund is full, and whether it should be is a pending decision in `docs/refund-flow.md` and `docs/payments.md`.

**How it works in Stripe** (checked against "Create a refund", `/api/refunds/create`, and "Refund and cancel payments", `/refunds`): `refunds.create` takes an optional `amount`, in cents, up to what is still unrefunded. A payment can have several partial refunds, and each one has its own Refund object, status and events. The Dashboard also lets the club issue a partial refund by hand.

**What changes in our system.**

- **The payment holds one refund today**: one `gatewayRefundId`, and its states (`REFUND_REQUESTED`, `REFUND_CONFIRMED`, `REFUND_FAILED`) describe that single refund. Several refunds would need their own entity inside the payment, each with its id, amount and status, and the payment's status would come from them (partly or fully refunded).
- **The idempotency key** of `createRefund` is `refund-<paymentUuid>`, so a second refund of the same payment would get the first one back. It would need a key per refund.
- **The refund webhook** today ignores, with a warning, a refund other than the one the payment has (see "Decisions" in `docs/refund-flow.md`). It would have to record it instead.
- **How much is refunded** depends on the cancellation policy, and on what was actually charged, which a discount can make lower than the price (see "Support discount codes").

**Decision.** Pending: first, the cancellation policy.

**Done when** a cancellation can refund part of the amount charged, a payment can hold several refunds with their own status, the refund webhook records refunds made in the Dashboard whatever their amount, and `docs/refund-flow.md` (and its `.es.md` twin) describes it.

### Model the club, for several clubs

**Goal.** Let the platform serve several clubs, each with its own configuration. Today there is a single, implicit club: its settings are constants and environment variables spread over the code.

**What becomes the club's configuration** (today, and where):

- Time zone: `LOCAL_TIME_ZONE`, read by `CancelReservationUseCase` (TODO there).
- Currency: `CURRENCY` in `StripePaymentGateway` and again in `ReservationConfirmedMail` (TODO in the email only).
- Cancellation deadlines by who cancels: `DEADLINE_IN_HOURS_BY_REQUESTER` in `CancelReservationUseCase` (TODO there).
- Email sender: the constant in `src/email/email.module.ts` (TODO there).
- Possibly its own Stripe account, if each club charges for itself (Stripe Connect; see "Who sells" in `docs/payments.md`). A topic of its own.

**Proposed design.**

- **`Club` is an aggregate of its own**, with its repository, like `Payment`. Its rules are those of its configuration: a valid time zone, whole non-negative deadline hours, a supported currency.
- **Other aggregates reference it by id, not by containment**: `Court` gets a `clubUuid`, and so do club administrators (see "Authenticate administrators and log their actions"). The club does not hold its courts: a reservation on any court would lock the whole club and load all its courts.
- **The reservations use cases read it, they do not change it**: they read the club's configuration (time zone, deadline hours, currency) before calling the domain, without taking the club's lock. A read-only query (a `.query.ts`) may be enough, instead of loading the aggregate.
- **What was applied is copied, not looked up again later**: changing the club's configuration must not rewrite the past. The payment already keeps its amount; it would also keep its currency, taken from the club when the payment is created, and the email and the refund would read it from the payment.

**Decision.** Pending: whether the club lives in the reservations context or in a context of its own for managing clubs that publishes its configuration to reservations. Within reservations is the simplest start.

**Done when** clubs exist with their configuration, courts and club administrators belong to one, every constant and variable listed above is read from the club (or from the payment, for the currency) and their TODOs are gone, and `docs/architecture.md` (and its `.es.md` twin) describes the club aggregate.

### Send emails through a transactional outbox

**Problem.** The confirmation email is sent after the transaction commits and before the payment webhook answers (see step 4 in `docs/reservation-flow.md`). If the process dies between the two, the reservation is confirmed but the email is never sent; if sending fails after `@nestjs/mail`'s retries, it is only logged. Both are rare, and a lost email is resolved by hand for now.

**Proposal.** `@nestjs/outbox`, which `@nestjs/mail` documents as the way to send after a commit: the use case adds a message to an outbox table in the same transaction (`outbox.add(tx, …)`), a relay process sends it from an `@OnOutboxMessage` handler with the mailer's own retries off, and permanent failures go to a dead letter table. The use cases would not change, only the adapter of `CustomerNotificationGateway`; the call to it would move inside the transaction.

**Cost.** Its own tables and migrations, a relay running, a dead letter table that someone has to watch, `withLock` passing the transaction in progress to its callback, and a young package (see "Alternatives considered" in `docs/refund-flow.md`).

**Decision.** Pending: worth it when there are several side effects that must not be lost (more emails, notices to the club) or when lost emails start to happen.

**Done when** emails are sent from the outbox, a failure is retried and then kept as a dead letter, and `docs/reservation-flow.md` (and its `.es.md` twin) describes it.
