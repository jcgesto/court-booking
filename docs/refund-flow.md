# Refund flow

How a paid reservation is canceled and refunded: how a refund works in Stripe, and our flow to cancel a reservation ("Canceling a reservation"), implemented by the cancellation use case and the refund webhook. Some parts are still open, see "Pending decisions". Payment requirements and the Stripe setup are in `docs/payments.md`. How a reservation is held and paid is in `docs/reservation-flow.md`.

## How a refund works in Stripe

Checked against Stripe's documentation: "Refund and cancel payments" (`/refunds`), the Refund object (`/api/refunds/object`), "Create a refund" (`/api/refunds/create`) and "Simulate an asynchronous refund" (`/testing`).

### Two steps, but not like the payment

- **We start it.** A refund is created with an API call (`refunds.create`) with the payment's `payment_intent`. The answer is the Refund object, which already carries a status.
- **Its status can change afterwards.** Stripe notifies the changes by webhook. Refunds are asynchronous: a refund can look successful and fail later, or start as pending and succeed later.
- **`succeeded` is not final.** It means that Stripe accepted the refund and sent it to the customer's bank or card issuer, not that the customer has the money. Stripe never sends a "money received" confirmation: the only thing that can come later is a failure.

### Answer to the first call

- **`succeeded`.** The usual case with cards. In the sandbox a full refund by `payment_intent` is `succeeded` at once (see "Stripe setup" in `docs/payments.md`).
- **`pending`.** Stripe has not sent it yet. The documented reason for cards is that the available Stripe balance does not cover the refund: Stripe holds it as pending for up to 45 days.
- **An error, not a Refund.** When the refund cannot be created, Stripe does not return a Refund with `status: "failed"`: the call fails. In the Node SDK it throws:
  - `StripeInvalidRequestError`, with `code` saying why, for example `charge_already_refunded`, `refund_disputed_payment` (the customer disputed the charge) or `amount_too_large`;
  - like any Stripe call, a network, authentication, rate limit or Stripe error (`StripeConnectionError`, `StripeAuthenticationError`, `StripeRateLimitError`, `StripeAPIError`). In these cases it is not known whether the refund was created, so the call is made with an idempotency key: retrying with the same key does not create a second refund.
- `requires_action` does not apply to us. It only happens with payment methods without native refund support (Stripe's examples: Konbini, PromptPay, Boleto and bank transfers), where Stripe asks the customer for bank details. Konbini, Boleto and bank transfers are excluded at checkout (`DELAYED_PAYMENT_METHOD_TYPES`, see "Steps" in `docs/reservation-flow.md`), and PromptPay is not offered for payments in euros.

### Transitions afterwards

| From | To | When | Event |
| --- | --- | --- | --- |
| `pending` | `succeeded` | The balance covers the refund | `refund.updated` |
| `pending` | `failed` | 45 days without enough balance (`failure_reason: insufficient_funds`) | `refund.failed` |
| `succeeded` | `failed` | The bank or card issuer rejects it and returns the money to Stripe, up to 30 days later | `refund.failed` |
| `pending` or `succeeded` | `canceled` | Someone cancels it by hand in the Dashboard, within a short window (30 minutes in the sandbox). Card refunds cannot be canceled through the API | Not documented |

- `failed` and `canceled` are final. Stripe treats a cancellation as a kind of failure: the Refund carries `failure_reason` and `failure_balance_transaction` too.
- When a refund fails, the money goes back to our Stripe balance (`failure_balance_transaction`) and the customer must be refunded some other way.
- `failure_reason` is one of `charge_for_pending_refund_disputed`, `declined`, `expired_or_canceled_card`, `insufficient_funds`, `lost_or_stolen_card`, `merchant_request` or `unknown`.

### Events

- `refund.created`: sent when a refund is created, also for refunds made in the Dashboard. It carries the refund with its initial status, so the initial status arrives twice: in the answer to the call and in this event.
- `refund.updated`: sent when the refund changes, including adding metadata or the reference number to trace it.
- `refund.failed`: sent when the refund fails.
- `charge.refunded` is also sent; Stripe recommends `refund.created` for the details of the refund. `charge.refund.updated` is deprecated.

In every event the Refund is in `data.object`. In the `*.updated` events, `data.previous_attributes` has only the fields that changed, with their previous value.

### Example payloads

Trimmed, with made-up ids. `metadata.bookingId` is what `createRefund` sends; Stripe does not add it, so a refund made in the Dashboard comes without it.

Answer to `refunds.create` (`pending` is the same with `"status": "pending"`):

```json
{
  "id": "re_3QxAbc2eZvKYlo2C0aBcDeFg",
  "object": "refund",
  "amount": 1500,
  "currency": "eur",
  "charge": "ch_3QxAbc2eZvKYlo2C1hIjKlMn",
  "payment_intent": "pi_3QxAbc2eZvKYlo2C1oPqRsTu",
  "metadata": { "bookingId": "6f1c2a3e-8b4d-4e5f-9a6b-7c8d9e0f1a2b" },
  "reason": "requested_by_customer",
  "status": "succeeded",
  "failure_reason": null
}
```

An error from `refunds.create` (an HTTP 400; the SDK throws it as `StripeInvalidRequestError`; the `message` is made up):

```json
{
  "error": {
    "type": "invalid_request_error",
    "code": "charge_already_refunded",
    "message": "Charge ch_3QxAbc2eZvKYlo2C1hIjKlMn has already been refunded."
  }
}
```

`refund.updated`, from `pending` to `succeeded`:

```json
{
  "id": "evt_3QxDef2eZvKYlo2C0vWxYzAb",
  "object": "event",
  "type": "refund.updated",
  "data": {
    "object": {
      "id": "re_3QxAbc2eZvKYlo2C0aBcDeFg",
      "object": "refund",
      "amount": 1500,
      "payment_intent": "pi_3QxAbc2eZvKYlo2C1oPqRsTu",
      "metadata": { "bookingId": "6f1c2a3e-8b4d-4e5f-9a6b-7c8d9e0f1a2b" },
      "status": "succeeded",
      "failure_reason": null
    },
    "previous_attributes": { "status": "pending" }
  }
}
```

`refund.failed`, from `succeeded` to `failed`:

```json
{
  "id": "evt_3QxGhi2eZvKYlo2C0cDeFgHi",
  "object": "event",
  "type": "refund.failed",
  "data": {
    "object": {
      "id": "re_3QxAbc2eZvKYlo2C0aBcDeFg",
      "object": "refund",
      "amount": 1500,
      "payment_intent": "pi_3QxAbc2eZvKYlo2C1oPqRsTu",
      "metadata": { "bookingId": "6f1c2a3e-8b4d-4e5f-9a6b-7c8d9e0f1a2b" },
      "status": "failed",
      "failure_reason": "expired_or_canceled_card",
      "failure_balance_transaction": "txn_3QxGhi2eZvKYlo2C0jKlMnOp"
    }
  }
}
```

### Testing in the sandbox

Stripe has test payment methods that simulate the asynchronous cases (see "Simulate an asynchronous refund" in `/testing`). With any other test card, refunds succeed.

| Case | Card number (Checkout page) | Payment method (API) |
| --- | --- | --- |
| Starts `pending`, later `succeeded` (`refund.updated`) | `4000000000007726` | `pm_card_pendingRefund` |
| Starts `succeeded`, a few minutes later `failed` (`refund.failed`) | `4000000000005126` | `pm_card_refundFail` |

### Not verified

- Whether a failure sends `refund.updated` as well as `refund.failed`. It only matters if the handling depends on receiving one or both; it can be checked in the sandbox with `4000000000005126` and `stripe listen`.
- Which event a cancellation sends.
- Refunds with payment methods other than cards (Apple Pay and Google Pay count as cards): without enough balance they fail instead of staying pending, and the documentation does not say whether that failure comes in the answer to the call or later. It depends on which payment methods are enabled in the Dashboard.

## Canceling a reservation

Designed, not implemented yet. A cancellation touches two systems, our database and Stripe, with no transaction in common: whatever the order, one can end up changed and the other not. The design chooses which mismatch is accepted and how it is corrected.

### Rules

- **Only an `ACTIVE` reservation can be canceled.** A job will mark a reservation `COMPLETED` when it starts (it does not exist in the code yet); from then on it can no longer be canceled.
- **A deadline:** a reservation cannot be canceled less than 24 hours before it starts. The hours are not a constant of the domain: the cancellation use case reads them from the club's settings (`GetClubSettingsQuery`), by who requests the cancellation, and passes them to `cancel` and `ensureCanBeCanceled` as `deadlineInHours`. The deadline is checked against the moment the cancellation is requested (`requestedAt`), not the moment it is applied, so checking it twice always gives the same result.
- **A payment with nothing charged** (no `gatewayPaymentId`) must not call Stripe. For now its reservation cannot be canceled (see "Decisions").
- **A desk payment never calls Stripe.** A reservation paid at the desk (`payment.channel` is `DESK`, see "Reservation at the desk" in `docs/reservation-flow.md`) follows the same rules above, with the customer's deadline or none for the club, but canceling it only cancels the reservation: no refund is created and the payment is left as it is.

### Steps

```
CancelReservationUseCase.execute(reservationUuid)
│
├─ requestedAt = now
│
├─ ① No lock (read only)
│     court = the reservation's court (one query, the last committed state)
│     court.ensureReservationCanBeCanceled(reservationUuid, requestedAt)
│        └─ throws ReservationNotFoundError,
│                  ReservationStatusNotValidForCancellationError (not ACTIVE),
│                  or a deadline error (name to be decided)
│     the reservation's payment → uuid, gatewayPaymentId
│     ── if it throws: the error reaches the customer, nothing has changed
│
├─ ② No lock (only if gatewayPaymentId is not null)
│     refund = paymentGateway.createRefund(...)     idempotency key refund-<paymentUuid>
│     ── if it fails: error to the customer, nothing has been saved (they can retry)
│
└─ ③ Lock (write)
      court = findByUuid(courtUuid)
      court.cancelReservation(reservationUuid, requestedAt, refund)
         ├─ this.ensureReservationCanBeCanceled(reservationUuid, requestedAt)
         ├─ reservation → CANCELED
         └─ payment:
              no gatewayPaymentId → state pending (see "Pending decisions")
              refund succeeded    → REFUND_REQUESTED → REFUND_CONFIRMED
              refund pending      → REFUND_REQUESTED
      save(court)
      ── if it fails: the money is refunded and the reservation is still ACTIVE
                   → the customer retries (the key returns the same refund), or
                   → the refund webhook corrects it
```

- **`ensureReservationCanBeCanceled`** holds the cancellation rules once. Step ① calls it so that Stripe is not called for a cancellation that is not valid; step ③ calls it again through `cancelReservation`, under the lock, and that second call is what guarantees the rules.
- **Step ① takes no lock.** It saves nothing, and the lock only stops others from changing the aggregate between reading and saving. A lock in step ① would be released before calling Stripe anyway.
- **Between ① and ③** the reservation can only change through another cancellation (same idempotency key, so Stripe returns the same refund; the court only loads its active and pending reservations, so the second cancellation does not find the reservation in step ③ and ends in `ReservationNotFoundError`, with nothing changed) or the `COMPLETED` job, which cannot act there: the deadline is far longer than the call to Stripe.
- **Stripe is called with no lock held,** as "Concurrency" in `docs/architecture.md` requires: the lock lasts as long as a transaction.
- **The use case translates the refund's result** into domain operations. The domain does not receive the port's types (`RefundCreationStatus`), which the dependency rule forbids.
- **The mismatch that remains:** Stripe refunds and step ③ fails to save. It is corrected if the customer retries, or by the refund webhook (`refund.created`, which finds the payment by its `payment_intent`), which must then cancel a reservation that is still `ACTIVE` without applying the deadline, since the money has already been refunded.
- **The webhook and the cancellation can apply the same refund.** Stripe sends `refund.created` as soon as it accepts the refund, so it can reach the lock before step ③. Whichever comes first cancels the reservation and records the refund. If the cancellation comes second, it finds the payment with a `gatewayRefundId` and ends without changing anything or failing; if the webhook comes second, it only brings the payment to the refund's current status.

### Payment states

`COMPLETED` → `REFUND_REQUESTED` always, the only way into a refund. Then `REFUND_REQUESTED` → `REFUND_CONFIRMED` when Stripe answers `succeeded`, either at once (both transitions happen before the same save) or later with `refund.updated`. From `REFUND_REQUESTED` or `REFUND_CONFIRMED`, `REFUND_FAILED` when `refund.failed` arrives, since `succeeded` is not final. A failed refund is resolved by hand, since the customer has to be refunded some other way. `REFUND_FAILED` does not exist in the code yet.

### Alternatives considered

- **Calling Stripe inside the lock,** with a short timeout. Discarded: it breaks "Concurrency" in `docs/architecture.md`, and it does not close the mismatch either, because a rollback does not undo a refund that Stripe already made (a timeout without an answer, or a commit that fails after Stripe accepted).
- **Changing the reservation first and calling Stripe after** (two transactions). Discarded: if Stripe fails, a requested refund is saved that Stripe does not know about, and nothing retries it.
- **A transactional outbox** (`@nestjs/outbox`): the cancellation and a "create refund" message are saved in one transaction, and a relay calls Stripe and retries until it succeeds. It closes the mismatch, but costs a young package (0.1.4, not tested with Drizzle 1.0.0-rc), its own schema and migrations, a relay and a dead letter table that someone has to watch, for a rare case. It fits our transactions if `withLock` passes the transaction in progress to its callback as an opaque handle, so the use case calls `outbox.add(tx, …)` without knowing Drizzle. To reconsider when there are more asynchronous side effects, such as emails.

## Decisions

- **The `payment_intent` id is stored with the payment.** It is needed to create the refund. The payment webhook stores it as `gatewayPaymentId` when it processes `checkout.session.completed`, which carries it (see step 4 in `docs/reservation-flow.md`), so refunding needs no extra call to retrieve the session. A payment with nothing charged has none, and its refund must not call Stripe.
- **The order in the use case:** check without a lock, call Stripe, and apply the result under the lock, checking again (see "Canceling a reservation").
- **The reservation becomes `CANCELED` and the court is free** once Stripe has accepted the refund, whether it is `succeeded` or `pending`.
- **A cancellation deadline** of 24 hours before the reservation starts, checked against `requestedAt`. `requestedAt` is the club's local wall-clock time (`Temporal.PlainDateTime`), like the reservation's start: the use case turns the current instant into it with the club's time zone, so the domain knows nothing about time zones. The 24 hours are wall-clock hours, so around a daylight saving change the real margin is 23 or 25 hours.
- **A reservation with nothing charged cannot be canceled for now** (`NothingChargedToRefundError`), until the state of its payment is decided.
- **Canceling a desk reservation only cancels the reservation.** The club returns the money at the desk, and the platform records no refund: the payment stays `COMPLETED`, with no `gatewayRefundId`. The use case does the checks of step ① and then follows one of two paths, each in a private method of its own: steps ② and ③ for an online payment, or, for a desk payment, reloading the court under the lock and canceling the reservation. The domain says which one applies (`payment.isRefundedAtDesk()`), because where the money is returned is a business fact; the use case decides from it whether Stripe is called, which the domain does not know about. A reservation with no payment still fails with `ReservationWithoutPaymentError`. Since the payment does not change, `GET /court/:courtUuid/reservation/:reservationUuid` returns `payment.channel` so that the frontend can tell "refunded at the club" from "paid online, refund pending".
- **The refund's id is stored with the payment** as `gatewayRefundId`, when the refund is requested.
- **A refund event finds its payment by the `payment_intent`** (`gatewayPaymentId`), and the reservation through the payment's `reservationUuid`. The `bookingId` in the `metadata` is not used: refunds made in the Dashboard do not carry it. A refund whose `payment_intent` matches no payment of ours is not processed (`PaymentNotFoundError`): the webhook logs it and answers 200.
- **`refund.created`, `refund.updated` and `refund.failed` bring the payment to the refund's current status.** Stripe does not guarantee the order of events ("Event ordering" in `/webhooks`), so an event is taken as a notice that the refund changed, not as its status: the webhook asks Stripe for the current refund (`getRefund`, outside the lock) and, under the court's lock, applies it. If the payment has no `gatewayRefundId` yet (a failed step ③, or a refund made in the Dashboard), the reservation is canceled without the deadline (`cancelAfterRefund`) and the refund is recorded; then the payment moves to the current status (`confirmRefund` or `failRefund`). Since a refund's status only moves forward and the domain does not let a payment move back, events applied twice or out of order give the same result. A refund other than the one the payment has, or a status the platform does not handle (`canceled`, `requires_action`), is logged and not applied.
- **Every change to a payment takes its court's lock,** even when the court does not change: two lock keys on the same row would not exclude each other.
- **A refund event that arrives before the payment is completed is resolved by hand.** Stripe does not order events of different types either, so a refund made in the Dashboard seconds after paying can arrive before `checkout.session.completed`. The reservation is still `PENDING`, `cancelAfterRefund` rejects it (`ReservationStatusNotValidForCancellationError`), the webhook logs it and answers 200, and the payment event then activates a reservation whose money has already been refunded. It is very unlikely, so for now it is left to the log. If it is ever seen, the webhook would answer with a non-2xx status so that Stripe retries it once the payment is completed.

## Pending decisions

- **Cancellation policy:** whether the refund is full or partial (also pending in `docs/payments.md`).
- **Who asks for the refund:** the customer with the reservation's secret token (see `docs/privacy.md`; it does not exist in the code yet), an administrator, or both.
- **The payment's state** when a reservation with nothing charged is canceled. Until then, canceling it is rejected.
- **How Stripe's final errors in step ② are handled,** for example `charge_already_refunded` (treat it as already refunded?) or `refund_disputed_payment`.
- **Whether the payment's state changes are recorded,** to work out what happened and in what order when a refund goes wrong: with the refund webhooks, states arrive late, out of order or more than once, and `REFUND_FAILED` can come after `REFUND_CONFIRMED`. One column per state keeps only the last time each state was entered, so the option is a table that only gains rows, saved in the same transaction as the payment: payment, state before and after, when, and what caused it (the use case, or the webhook with its `event.id` and `event.type`). The `event.id` would also stop the same webhook from being processed twice. To decide: which time is stored for an event, ours or Stripe's `created`, and whether the reservation records its own the same way. Until the webhooks exist, Stripe's history (its events API keeps 30 days) and our logs, with the ids, are enough. To decide together with the events that are processed.
- **Canceled refunds** (`canceled`): handled like a failure, or ignored if nobody at the club cancels refunds from the Dashboard.
- **Emails** to the customer when the refund is requested, succeeds or fails (also pending in `docs/reservation-flow.md`).
