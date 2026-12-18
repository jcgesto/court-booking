# Reservation flow

How a reservation is made and paid: how long the court is held, how the payment is charged and what the customer sees. Payment requirements, taxes and the Stripe setup are in `docs/payments.md`. Locks and transactions are in `docs/architecture.md`, section "Concurrency".

## Summary

1. The customer asks for a slot. The court is held for them for **10 minutes** with a pending reservation.
2. They are sent to Stripe's payment page. The system keeps the id of that page (the Checkout Session).
3. If the customer pays in time, Stripe notifies the system by webhook and the reservation becomes active.
4. If the hold ends first, a scheduled job **expires the Checkout Session** in Stripe, so the customer can no longer pay, and then marks the reservation as expired. The court is free again.
5. The return page does not assume the payment went through: it shows the actual status of the reservation.

## Holding the court

- The court is held for **10 minutes** (`EXPIRATION_TIME_IN_MINUTES` in `Reservation`). The hold is short on purpose: a court must not be blocked for long by someone who does not pay.
- Stripe does not allow a payment page that lasts less than that: a Checkout Session's `expires_at` must be **between 30 minutes and 24 hours after the session is created**. So the hold is not enforced with `expires_at`, but by **expiring the session from our side** when the hold ends. Stripe describes this approach in "Manage limited inventory" (`/payments/checkout/managing-limited-inventory`).
- The session is still created with `expires_at` **31 minutes** after its creation, as a safety net: if the job stops working, nobody can pay after that. The extra minute covers the time between computing the value and Stripe creating the session.
- The hold lasts 10 minutes plus, at most, the interval between two runs of the job. A payment made in that margin is accepted.

## Why Stripe decides the race

- Stripe only expires a session whose status is `open`, which means that payment processing has not started. Once the customer submits the payment the session stops being `open`, and Stripe refuses to expire it.
- So between "the customer pays" and "the job expires the session", Stripe decides which one happened first, and the system only reflects it. The job **always expires the session in Stripe before marking the reservation as expired**. A reservation is never `EXPIRED` with its payment charged.
- The same applies to anything else that takes a `PENDING` reservation out of `PENDING` (for example, a cancellation): it must expire the session first.

## Steps

### 1. Reserve the court

The reserve use case validates the request and, holding the court's lock (see "Concurrency"):

- creates the reservation as `PENDING`, with its payment as `REGISTERED` and the amount computed from the slots, counted with the club's slot duration;
- saves the court and releases the lock.

### 2. Start the payment

After the commit, never while holding the lock:

- The Stripe Checkout Session is created with `expires_at` 31 minutes away and the reservation uuid as `client_reference_id` and as `bookingId` in the `metadata` of the session. It is the only value sent in `metadata` (see `docs/privacy.md`).
- **Only payment methods confirmed at once are offered.** The session excludes, with `excluded_payment_method_types`, the methods whose payment is confirmed hours or days later: bank debits (SEPA and others), bank transfers (`customer_balance`) and vouchers, as grouped in Stripe's payment methods overview. The court is held for 10 minutes, not for days. The list is in `DELAYED_PAYMENT_METHOD_TYPES` in the Stripe adapter; the other methods are managed in the Stripe Dashboard. It is a list of exclusions: a new delayed method enabled in the Dashboard is not excluded until it is added there.
- The session id is saved with the payment.
- Only then is the session's payment page URL returned to the customer, who is redirected to it. A customer can never pay a session whose id the system does not have, so the job can always expire it.
- **If Stripe fails, or saving the session id fails**, the customer sees "we could not start the payment, try again" and never gets the URL. The reservation stays `PENDING` until its hold ends. If the session was created anyway, nobody has its URL and Stripe expires it after 31 minutes.

### 3. The customer pays

On Stripe's page. The payment is charged directly; there is no separate authorization and capture.

### 4. Stripe notifies the payment (webhook)

The webhook verifies that the notification comes from Stripe and handles `checkout.session.completed`. It finds the reservation by its `bookingId` and, holding the court's lock:

- **The reservation is `PENDING`.** It becomes `ACTIVE` and the payment `COMPLETED`, and they are saved. The payment keeps the session's `payment_intent` as `gatewayPaymentId`, which refunds are made against (see `docs/refund-flow.md`). It is null when the session has none (a total of 0 creates no PaymentIntent). The reservation's access token is issued in the same transaction, and once the transaction commits, and before the webhook answers, the confirmation email is sent with the link to manage the reservation (see `docs/reservation-access-token.md`). If the email cannot be sent, it is logged with the reservation's id and the webhook still answers 200: the reservation is paid and stays active.
- **The reservation is already `ACTIVE` or `COMPLETED`** (a repeated notification: a `COMPLETED` reservation was `ACTIVE` before, so its payment was already applied). Nothing changes: no new token is issued and no email is sent.
- **Any other case** (the reservation is `EXPIRED` or `CANCELED`, or does not exist) should not happen, because the job expires the session before the reservation leaves `PENDING`. It is logged as an error with the ids only, the webhook answers 200 so Stripe does not retry a notification that can never succeed, and it is resolved by hand. There is no automatic refund.

The reservation is only confirmed when the session's `payment_status` is `paid`. With asynchronous payment methods a session can be `complete` while the money has not arrived yet; they are excluded when the session is created (step 2), so `checkout.session.async_payment_succeeded` and `checkout.session.async_payment_failed` are not handled.

Other notifications are acknowledged and ignored. If saving fails, the webhook does not answer with a 2xx, so Stripe sends the notification again later.

### 5. The hold ends (scheduled job)

A scheduled job runs every minute on a single instance. For each `PENDING` reservation whose `expiresAt` has passed:

- **It has no session id** (step 2 failed): the reservation becomes `EXPIRED`. Its customer never got a payment page.
- **It has a session id:** the job asks Stripe to expire the session.
  - **Stripe expires it:** the reservation becomes `EXPIRED` and the court is free.
  - **Stripe refuses:** the session is no longer `open`. Stripe does not document the error code for this, so the job retrieves the session and acts on its `status`, which is documented:
    - `expired`: the reservation becomes `EXPIRED`. This also covers a previous run that expired the session but failed to save.
    - `complete`: the customer paid in time. The reservation is left `PENDING` for the webhook to confirm it.

The call to Stripe is made without holding the court's lock, so an HTTP request never blocks new reservations of that court. Then, holding the lock, the job reloads the court and marks the reservation `EXPIRED`, with its payment, only if it is still `PENDING`. If it no longer is (the webhook confirmed it in between), the domain rejects the change and the job logs the error with the ids only. Each reservation is handled on its own: a failure is logged and the job moves on to the next one, which picks it up again on the following run if it is still `PENDING`.

### 6. The customer comes back

- The return page belongs to the platform's own frontend, at `{FRONTEND_BASE_URL}/reservation/{reservationUuid}/success`: `ReserveCourtUseCase` reads the frontend URL from the club's settings (`GetClubSettingsQuery`, which today takes it from the `FRONTEND_BASE_URL` environment variable, see `.env.example`) and passes that URL to Stripe as the checkout's `success_url`. It **does not assume** the reservation is confirmed: it asks the backend for the reservation's status until the webhook has resolved it, which usually takes a few seconds.
  - **Confirmed:** "Your reservation is confirmed."
  - **Expired:** "Your reservation expired before the payment arrived. You have not been charged. Please make the reservation again."
  - **Taking longer than usual:** "We will let you know by email."
- A customer who stays on Stripe's page after the session has expired sees Stripe's message that the session has expired, and cannot pay.
- The status is queried with the reservation's secret token, never with its id alone (see `docs/privacy.md`).
- The exact pages and their URLs will be defined with the frontend.

## Reservation at the desk

The club can reserve a court for a customer who pays at the desk, without going through Stripe: `POST /admin/court/:courtUuid/reservation` (`ReserveCourtAtDeskUseCase`). It takes the customer (name, email, phone), the range and, optionally, `amountInCents`, what the customer paid at the desk. When it is left out, the court's price is used (slots, counted with the club's slot duration, × cost per slot); 0 is valid and means free; a negative amount is rejected with 400 (`NegativeAmountError`), and so is `null`, a string or a decimal. It answers `201` with `{ "reservationUuid": "…" }`, so that the club can cancel it later.

- **The same rules as any reservation:** the times being consistent with the club's slot duration (409), opening hours and overlaps are checked by `Court.reserveCourt`, under the court's lock, and the reservation blocks the slot like any other.
- **No hold and no Stripe.** The reservation is created `ACTIVE` with no `expiresAt` (`PaymentChannel.DESK`), and its payment `COMPLETED` with the amount and no checkout, gateway payment or refund id. The payment gateway is never called. The reservation does not store the channel; the payment does (`payment.channel`).
- **The same confirmation as an online reservation:** the access token and the email (see "6. The customer comes back"), sent after the lock. The email shows the amount paid at the club and says that refunds are handled at the club. A failure sending it is logged and does not fail the reservation.
- **Cancellation:** the same rules (the customer's 24 hours, none for the club), but it only cancels the reservation; see "Canceling a reservation" in `docs/refund-flow.md`.

## States

Target model. The code does not have all these states yet.

### Reservation

| State | Meaning |
| --- | --- |
| `PENDING` | The court is held and the payment has not been resolved yet |
| `ACTIVE` | The payment has been accepted: the reservation is confirmed |
| `EXPIRED` | The hold ended and the payment session was expired before the customer paid; the court is free |
| `CANCELED` | Canceled by the customer or the club |
| `COMPLETED` | The reserved slot has already been played |

A reservation made at the desk starts `ACTIVE`, without going through `PENDING`. Transitions: `PENDING` → `ACTIVE`, `EXPIRED` or `CANCELED`; `ACTIVE` → `COMPLETED` or `CANCELED`.

### Payment

| State | Meaning |
| --- | --- |
| `REGISTERED` | Created with the reservation; the customer has not paid yet |
| `COMPLETED` | The amount has been charged |
| `EXPIRED` | Its reservation expired before the customer paid; no money was moved |
| `REFUND_REQUESTED` | Stripe has accepted the refund and has not sent it yet |
| `REFUND_CONFIRMED` | Stripe has sent the refund (`succeeded`); it can still fail later |
| `REFUND_FAILED` | The refund failed; the customer has to be refunded by hand |

A payment made at the desk starts `COMPLETED`. Transitions: `REGISTERED` → `COMPLETED` or `EXPIRED`; `COMPLETED` → `REFUND_REQUESTED` → `REFUND_CONFIRMED` or `REFUND_FAILED` (when Stripe answers `succeeded` at once, the payment goes through `REFUND_REQUESTED` and `REFUND_CONFIRMED` in the same save); `REFUND_CONFIRMED` → `REFUND_FAILED`. When a reservation expires, its payment expires with it. How a cancellation reaches these states is in "Canceling a reservation" in `docs/refund-flow.md`.

### Differences from the current code

- The scheduled job runs on every instance of the application: nothing makes it run on a single one yet. `waitForCompletion` only stops a run from overlapping the previous one within the same instance. Two instances running it at once is safe, because each reservation is expired only if it is still `PENDING`, but it does the work twice.

## Pending decisions

- Whether `checkout.session.expired` is also processed, or the job alone marks reservations as `EXPIRED`.
- Whether repeated webhook events are also discarded by their `event.id` (see [issue #10](https://github.com/jcgesto/court-booking/issues/10), "Store the payment gateway events we receive"). Today the transitions are idempotent: a repeated event changes nothing.
- What the job does when it finds a session `complete` whose webhook never arrived: wait, or confirm the reservation itself.
- Emails: the confirmation is sent; whether the customer is also emailed when a reservation expires or is refunded, and the production provider (there is no production mail transport yet).
- Return pages: URLs, whether `cancel_url` is used, and the endpoint that returns the status with the secret token.
- Cancellation policy and refunds (also pending in `docs/payments.md`; how a refund works in Stripe and its own pending decisions are in `docs/refund-flow.md`).
