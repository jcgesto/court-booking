# Refund flow

How a paid reservation is refunded. For now this document only records how a refund works in Stripe; our own flow (who asks for it, what happens to the reservation and the court) is still to be decided, see "Pending decisions". Payment requirements and the Stripe setup are in `docs/payments.md`. How a reservation is held and paid is in `docs/reservation-flow.md`.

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
| `pending` or `succeeded` | `canceled` | Someone cancels it by hand in the Dashboard, within a short window (30 minutes in the sandbox). Card refunds cannot be cancelled through the API | Not documented |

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

Trimmed, with made-up ids. `metadata.bookingId` is what we would send ourselves; Stripe does not add it (see "Pending decisions").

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

## Decisions

- **The `payment_intent` id is stored with the payment.** It is needed to create the refund. The payment webhook stores it as `gatewayPaymentId` when it processes `checkout.session.completed`, which carries it (see step 4 in `docs/reservation-flow.md`), so refunding needs no extra call to retrieve the session. A payment with nothing charged has none, and its refund must not call Stripe.

## Pending decisions

- **Cancellation policy:** until when a reservation can be cancelled, and whether the refund is full or partial (also pending in `docs/payments.md`).
- **Who asks for the refund:** the customer with the reservation's secret token (see `docs/privacy.md`; it does not exist in the code yet), an administrator, or both.
- **The reservation and the court:** when the reservation becomes `CANCELLED` and the court is free again: when the refund is requested, or when it succeeds.
- **The payment's states.** The current model (`COMPLETED` → `REFUND_REQUESTED` → `REFUND_CONFIRMED`, see "States" in `docs/reservation-flow.md`) has no state for a failed refund, and `succeeded` is not final. To decide: what "confirmed" means, a state for a failed refund, and what happens when `failed` arrives after the refund was considered confirmed. A failed refund is resolved by hand, since the customer has to be refunded some other way.
- **How a refund event finds its reservation:** `bookingId` in the refund's `metadata` (the only value allowed in Stripe's `metadata`, see `docs/privacy.md`), or the `payment_intent`.
- **The order in the use case.** If the reservation is changed and then the call to Stripe fails, or Stripe refunds and then saving fails, the customer can end up refunded with the reservation still active. To decide which goes first and how a failure is recovered; the idempotency key (for example `refund-<paymentUuid>`) lets the call be retried without refunding twice.
- **Which events are processed:** `refund.updated` and `refund.failed`, deciding on the Refund's `status`; and what to do with refunds made by hand in the Dashboard, which carry no `bookingId`.
- **Cancelled refunds** (`canceled`): handled like a failure, or ignored if nobody at the club cancels refunds from the Dashboard.
- **Emails** to the customer when the refund is requested, succeeds or fails (also pending in `docs/reservation-flow.md`).
