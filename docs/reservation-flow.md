# Reservation flow

How a reservation is made and paid: how long the court is held, how the payment is charged and what the customer sees. Payment requirements, taxes and the Stripe setup are in `docs/payments.md`. Locks and transactions are in `docs/architecture.md`, section "Concurrency".

## Summary

1. The customer asks for a slot. The court is held for them for **10 minutes** with a pending reservation.
2. They are sent to Stripe's payment page, which **only authorizes** the payment: the money is held on their card, not charged.
3. Stripe notifies the system by webhook. If the reservation is still pending and within its hold, the payment is **captured** and the reservation becomes active. Otherwise the authorization is **cancelled**: the customer is not charged and has to start again.
4. The return page does not assume the payment went through: it shows the actual status of the reservation.

## Holding the court

- The court is held for **10 minutes** (`EXPIRATION_TIME_IN_MINUTES` in `Reservation`). The hold is short on purpose: a court must not be blocked for long by someone who does not pay.
- Stripe does not allow a payment page that lasts less than that: a Checkout Session's `expires_at` must be **between 30 minutes and 24 hours after the session is created**. The session is created with `expires_at` **31 minutes** after its creation; the extra minute covers the time between computing the value and Stripe creating the session.
- So the payment page outlives the hold, and a payment can arrive after the reservation has expired. That case is handled by authorizing and capturing separately, below.

## Authorize, then capture

- The Checkout Session is created with `payment_intent_data.capture_method: 'manual'`. When the customer pays, the amount is **authorized** (held on their payment method) but not charged.
- The system then decides: it **captures** the payment if the reservation is still valid, or **cancels** the authorization if not. A cancelled authorization is not a refund: the customer is never charged, and the hold disappears from their account.
- Only payment methods that support separate authorization and capture are accepted (cards, PayPal, Klarna… but not, for example, iDEAL). Checkout only offers the compatible ones.
- An authorization expires after some days (5–7 for online card payments). It is captured within seconds, so this does not affect the flow; it does mean that an authorization the system fails to cancel is released by itself.

## Steps

### 1. Reserve the court

The reserve use case validates the request and, holding the court's lock (see "Concurrency"):

- creates the reservation as `PENDING`, with its payment as `REGISTERED` and the amount computed from the slots;
- saves the court and releases the lock.

### 2. Start the payment

After the commit, never while holding the lock:

- The Stripe Checkout Session is created with manual capture, `expires_at` 31 minutes away and the reservation uuid as `client_reference_id` and as `bookingId` in the `metadata` of the session and of its PaymentIntent. It is the only value sent in `metadata` (see `docs/privacy.md`).
- The session's payment page URL is returned to the customer, who is redirected to it.
- **If Stripe fails** at this point, the customer sees "we could not start the payment, try again". The reservation stays `PENDING` until its hold expires. Nothing else is needed.

### 3. The customer pays

On Stripe's page. The amount is authorized, not charged.

### 4. Stripe notifies the authorization (webhook)

The webhook verifies that the notification comes from Stripe and finds the reservation by its `bookingId`. Then, holding the court's lock:

- **The reservation is `PENDING` and its hold has not expired.** The reservation becomes `ACTIVE` and the payment `AUTHORIZED`, and they are saved. After the commit, the payment is captured in Stripe, and then saved as `CAPTURED`.
- **The reservation is no longer valid** (its hold has expired, or it is not `PENDING`). The payment becomes `AUTHORIZATION_CANCELLED` and is saved. After the commit, the authorization is cancelled in Stripe. The customer is not charged. This holds even if the slot is still free: the customer has to start the reservation again.

**If Stripe fails when capturing or cancelling**, the webhook does not answer with a 2xx, so Stripe sends the notification again later. When it arrives again the webhook finds the reservation already decided and only retries the capture or the cancellation. The authorization lasts for days, so there is time.

The other order, capturing before saving the reservation as active, is ruled out: if the save failed, the money would be charged without a reservation.

### 5. The customer comes back

- The return page belongs to the platform's own frontend. It **does not assume** the reservation is confirmed: it asks the backend for the reservation's status until the webhook has resolved it, which usually takes a few seconds.
  - **Confirmed:** "Your reservation is confirmed."
  - **Expired:** "Your reservation expired before the payment arrived. You have not been charged. Please make the reservation again."
  - **Taking longer than usual:** "We will let you know by email."
- The status is queried with the reservation's secret token, never with its id alone (see `docs/privacy.md`).
- The exact pages and their URLs will be defined with the frontend.

## States

Target model. The code does not have all these states yet.

### Reservation

| State | Meaning |
| --- | --- |
| `PENDING` | The court is held and the payment has not been resolved yet |
| `ACTIVE` | The payment has been accepted: the reservation is confirmed |
| `EXPIRED` | The hold ended before the payment arrived; the court is free |
| `CANCELLED` | Cancelled by the customer or the club |
| `COMPLETED` | The reserved slot has already been played |

Transitions: `PENDING` → `ACTIVE`, `EXPIRED` or `CANCELLED`; `ACTIVE` → `COMPLETED` or `CANCELLED`.

### Payment

| State | Meaning |
| --- | --- |
| `REGISTERED` | Created with the reservation; the customer has not paid yet |
| `AUTHORIZED` | The amount is held on the customer's payment method |
| `CAPTURED` | The amount has been charged |
| `AUTHORIZATION_CANCELLED` | The hold was released without charging, because the reservation was no longer valid |
| `REFUND_REQUESTED` | A refund of a captured payment has been requested |
| `REFUND_CONFIRMED` | Stripe has confirmed the refund |

Transitions: `REGISTERED` → `AUTHORIZED` or `AUTHORIZATION_CANCELLED`; `AUTHORIZED` → `CAPTURED`; `CAPTURED` → `REFUND_REQUESTED` → `REFUND_CONFIRMED`.

### Differences from the current code

- `ReservationStatus` has no `EXPIRED`.
- `PaymentStatus` has `COMPLETED` instead of `AUTHORIZED` and `CAPTURED`, and no `AUTHORIZATION_CANCELLED`.
- `EXPIRATION_TIME_IN_MINUTES` is 5, not 10.
- The Checkout Session is created with the reservation's `expiresAt` as `expires_at`, instead of 31 minutes after its creation.

## Pending decisions

- Who marks `PENDING` reservations as `EXPIRED`: a scheduled job, or treating them as expired from their `expiresAt` when checking overlaps.
- Which webhook events are processed, and how repeated events are discarded (storing `event.id`, or relying on the transitions being idempotent).
- Emails: which ones are sent (confirmed, expired, refunded) and with which provider.
- Return pages: URLs, whether `cancel_url` is used, and the endpoint that returns the status with the secret token.
- Reconciliation: a process that finds `ACTIVE` reservations whose payment was never captured.
- Cancellation policy and refunds (also pending in `docs/payments.md`).
- Whether Stripe charges a fee for a cancelled authorization.
