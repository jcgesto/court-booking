# Payments

Functional payment requirements for the first version. Domain modelling is still pending; this document only records what the system must be able to do.

## Scope

- Payment provider: Stripe.
- A single merchant: the system itself charges directly. There are no multiple clubs charging on the same platform (no Stripe Connect for now).
- Stripe test environment only. Never live keys or live mode: this is a personal project and must not generate real charges.
- Keys go in environment variables, defined in the project's `.env` (never in the repo or in the chat).

## Who sells

- The seller is the club. For now, the company that owns the platform and the club are the same entity: it holds the Stripe account, charges and invoices.
- Deployment model: one installation per club. Each club has its own deployment, its own database, its own Stripe account and its own invoicing software, configured through environment variables.
- That is why nothing club-specific is written in the code: Stripe keys, webhook secret, id of the VAT rate in Stripe (`txr_…`), currency and return URLs after payment (success and cancellation).
- Out of scope: a single installation serving several clubs. That would require Stripe Connect (the platform would become an intermediary and its VAT would apply to the commission) and a different way of modelling the data.

## Taxes and invoicing

- **VAT**: a single rate, included in the final price (mandatory when selling to consumers). It is applied with a fixed Stripe rate (`tax_rates` with `inclusive: true`) on the Checkout Session, so that each payment stores the breakdown of net amount and tax in Stripe.
- **No Stripe Tax**: it only adds per-country calculation, and here everything is taxed in Spain at a single rate, because the court is in Spain. It also has a per-transaction cost. Stripe Tax does not issue invoices or file Spanish tax returns either.
- **Invoices**: issued by invoicing software certified for Verifactu, connected to Stripe. It invoices each payment and generates a corrective invoice for each refund, from Stripe's data and not from our reservations. We do not build our own invoicing: whoever builds it becomes an invoicing software manufacturer for Verifactu purposes. The provider is chosen by the accounting firm.
- Tax returns (303 and 390) are filed by the accounting firm; the platform does not file them.

## Personal data

- Only the customer's name and email are requested. Payment details are entered in Stripe and do not go through the platform.
- GDPR applies anyway, because name and email are personal data. Required: privacy policy (including that Stripe receives the data), record of processing activities, security measures and handling of customers' rights. The legal basis is performance of the contract; marketing emails would need separate consent.

## Stripe setup (local development)

Done and tested on 2026-11-12. A full test cycle was run without code: read the VAT rate, create the Checkout Session, pay with a test card and refund.

### Account and sandbox

- Stripe account not activated (business not verified). All development happens in the **"Tenis sandbox"** sandbox.
- There is no need to activate the account or click "Get live account" until real charges are going to be made.
- Without activating the account, the sandbox does not allow: creating or managing more sandboxes, or editing the public business details (public name, terms and privacy URLs).

### Environment variables (`.env`)

| Variable | Content | Source |
| --- | --- | --- |
| `STRIPE_SECRET_KEY` | Restricted key `rk_test_…` | Dashboard → API keys → restricted key `court-booking-local` |
| `STRIPE_TAX_RATE_ID` | VAT rate id `txr_…` (not a secret) | Dashboard → Tax rates |
| `STRIPE_WEBHOOK_SECRET` | `whsec_…` secret from the Stripe CLI on this machine | `stripe listen --print-secret` |

### Restricted key `court-booking-local`

Created with "Custom permissions", no template. Permissions verified as sufficient for the full flow, including on-the-fly pricing with `price_data`:

| Permission | Level |
| --- | --- |
| Checkout Sessions | Write |
| Charges and Refunds | Write (Stripe groups charges and refunds into a single permission) |
| PaymentIntents | Read |
| Tax Rates | Read |

Each environment (local, staging, CI) has its own key, so that one can be revoked without affecting the others.

### VAT rate

- `display_name: IVA`, `tax_type: vat`, 21 %, `inclusive: true`, country ES. The 21 % is provisional until the accounting firm confirms the rate.
- The percentage and the "inclusive" setting cannot be changed. To change the rate, create a new one, archive the previous one and update `STRIPE_TAX_RATE_ID`.
- The "Type" field in the Dashboard form fills in the visible name (`display_name`), not `tax_type`. `tax_type` was set with the CLI: `stripe tax_rates update <txr_id> -d display_name=IVA -d tax_type=vat`.

### Stripe CLI

- Connected to the sandbox with `stripe login`. The developer does this, because it is their session. The authorization expires after 90 days; it is renewed by running `stripe login` again.
- To check which account it is connected to: `stripe whoami --format json`.
- `stripe listen` receives the sandbox events. With `--forward-to localhost:3000/<webhook path>` it forwards them to the backend.
- `--live` is never used.

### Webhook events

- The webhook processes `checkout.session.completed` and `refund.created`. Any other event is acknowledged and ignored.
- `stripe listen` forwards every event, so nothing has to be configured locally. The webhook endpoint created in the Dashboard for any other environment must be subscribed to these events, and to `refund.updated` and `refund.failed` once they are processed.

### Test results

- A €15.00 session with the VAT rate gives `amount_total: 1500` and `amount_tax: 260` (net €12.40 + VAT €2.60). The payment page shows VAT as included.
- After paying, the session is `complete` / `paid` with its `payment_intent`. A full refund by `payment_intent` is `succeeded` instantly in the sandbox.
- With `curl` from Git Bash, non-ASCII characters (for example, "·") break the request: Stripe responds with a generic "Invalid request". This does not happen from Node.
- Still to be checked in the code: the `integration_identifier` parameter of `checkout.sessions.create`.

## Operations

1. **Pay for a reservation.** The user pays when booking a court. The reservation is only confirmed once the payment is completed.
2. **Cancel a reservation with a refund.** The user can cancel a paid reservation and get the amount refunded.

How a reservation is held, paid and confirmed (operation 1) is described in `docs/reservation-flow.md`. How a refund works in Stripe, and what is still to be decided about operation 2, is in `docs/refund-flow.md`.

## To be decided during modelling

- Cancellation policy: until when a reservation can be canceled and whether the refund is full or partial.
- How a refund is confirmed in the system (Stripe webhooks). See "Pending decisions" in `docs/refund-flow.md`.

## Open questions for the accounting firm

- VAT rate for court rental: 21 % standard, 10 % under art. 91.Uno.2.6º of the VAT Law, or exempt if the provider is a non-profit entity (art. 20.Uno.13º). It does not affect the code: only the configured `tax_rate` changes.
- Verifactu mandatory date: according to RDL 15/2025, 1 January 2027 for companies and 1 July 2027 for everyone else. There are reports of a further postponement to 2028 that could not be verified.
- Invoicing provider: it must be certified for Verifactu and integrate with Stripe (invoices and corrective invoices).
