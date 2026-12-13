# Payments

Functional payment requirements for the first version. Domain modelling is still pending; this document only records what the system must be able to do.

## Scope

- Payment provider: Stripe, with Stripe Connect: each club charges through its own connected account (see "Stripe Connect").
- Stripe test environment only. Never live keys or live mode: this is a personal project and must not generate real charges.
- Keys go in environment variables, defined in the project's `.env` (never in the repo or in the chat).

## Who sells

- The seller is the club: it is the merchant of record of each reservation, charges into its own Stripe account and invoices with its own invoicing software.
- Deployment model: a single installation serves every club. Each club has the same frontend with its own branding (white label), and adding a club needs no new deployment.
- That is why nothing club-specific is written in the code or in environment variables: the club's connected account, the id of the VAT rate in Stripe (`txr_…`), the currency and the return URLs after payment (success and cancellation) are the club's configuration (see the issue "Model the club, for several clubs"). Environment variables only hold what belongs to the platform, such as its Stripe key and the webhook secret.
- The code reads the club's settings (time zone, currency, locale, cancellation deadlines, email sender, frontend URL and VAT rate) only through the `GetClubSettingsQuery` port. Its adapter, `EnvironmentGetClubSettingsQuery`, still takes them from environment variables and constants, and the code still charges with a single Stripe account. Moving to Connect is still to be done.

## Stripe Connect

Decided on 2026-12-11.

- **SaaS model, with direct charges.** Checkout Sessions, refunds and discounts are created in the club's connected account, by passing its id on each call (`stripeAccount` in the SDK). As the club is the merchant of record, what relies on Stripe's data still holds: invoices issued from the club's payments, refunds read from the payment, and discounts in Stripe.
- **Discarded: charging every club through the platform's account** (destination charges, or a plain account that pays the clubs out). The platform would become the merchant of record, which changes invoicing and VAT, and it would bear the disputes and losses of every club. Promotion codes would also be shared by every club: the same text could not exist in two clubs, and a code of one club would be accepted on another club's reservation, because Stripe checks it on its own page without knowing the club.
- **The platform creates the club's account.** When a club is added, the backend creates its connected account with Accounts v2 (`POST /v2/core/accounts`) and stores its `acct_…` id with the club. The club does not sign up at stripe.com nor send us any id.
- **Onboarding is Stripe-hosted, for now.** The club completes Stripe's verification (company, representative, bank account) on a Stripe page reached through an Account Link (`POST /v2/core/account_links`). Chosen because there is no frontend yet and it can be tested from the backend alone. The embedded component (`account_onboarding`) can replace it once the frontend exists, with the same account.
  - The link is single-use and expires in minutes, so it is created when the club asks for it and never sent by email: messaging clients visit links to preview them, which uses them up.
  - Stripe sends the club to `refresh_url` when the link is no longer valid; it creates a new link and redirects again.
  - Stripe sends the club to `return_url` when it finishes or leaves for later, so reaching it does not mean onboarding is complete. The account's `requirements`, or the `v2.core.account[requirements].updated` event, tell.
- The data the club enters during onboarding go straight to Stripe and never through the platform.
- No payment is created for a club until its account can charge (`configuration.merchant.capabilities.card_payments.status` is `active`).
- A single Connect webhook endpoint receives the events of every connected account. Each event says which account it comes from (`event.account`).

### Pending decisions

- **The club's dashboard and who bears losses.** With the full Stripe Dashboard, Stripe bears the account's negative balances. With the Express dashboard or none, the platform does (Stripe rejects Express with Stripe bearing losses), and with none the platform must build the onboarding remediation, disputes, refunds and payouts screens itself.
- **Who pays Stripe's fees**, and whether the platform takes a commission on each reservation (`application_fee_amount`).

### Tested in the sandbox

Done on 2026-12-11 and 2026-12-12, by hand and without code (phase 1 of the issue "Charge through a test club's Stripe connected account").

- **Enabling Connect.** It can be enabled in the sandbox without activating the Stripe account. In the Dashboard, the option chosen was "Your merchants collect payments directly".
- **The test club.** Connected account "Club JC", `acct_1UlaN275JLcMByKc`. It was created from the CLI with `POST /v2/core/accounts`, with these settings: company in Spain, EUR, full Dashboard, Stripe collects the fees and bears the losses, and `card_payments` requested. Its onboarding was completed through an Account Link with Stripe's test data, and `card_payments` ended up `active` with no pending requirements.
- **Onboarding.** Stripe keeps what the club has entered: a new Account Link resumes where the previous one stopped. After finishing, Stripe sends the club to `return_url`.
- **VAT rate per club.** A session on the club's account rejects the platform's `txr_…` (`resource_missing`: "No such tax rate"). Each club needs its own rate in its own account. The test club's is `txr_1Ulalt75JLcMByKc6NHX2mPQ`, with the same values as the platform's (see "VAT rate"). It was created from the CLI with the developer's session, so the application's key only needs to read it.
- **Promotion codes per account.** A code only exists in the account where it was created. A session on the club's account accepts that club's codes and rejects the platform's, both from the API (`resource_missing`) and on the payment page ("This promotion code is invalid"). The same text can exist as a code in two accounts at once.
- **VAT with a discount.** With a 10 % code on €15.00, the total is €13.50 and the VAT (€2.34) is calculated on the discounted total.
- **Full cycle on the club's account.** The application's restricted key created the session with `price_data` and the club's VAT rate. After a test card payment, the session was `complete` / `paid`, and a refund by `payment_intent` was `succeeded`. The payment page reads "Pay Club JC".
- **Objects live in the club's account.** The payment and the refund are only found with the `Stripe-Account` header. Without it, Stripe answers `resource_missing`, as if they did not exist.
- **Webhook events.** `stripe listen --events-from @accounts` received the events of the club's account, each one with `account` set to the club's `acct_…`. Among them were `checkout.session.completed`, `refund.created` and `refund.updated`, with the `bookingId` metadata the application sends. They do not always arrive in order: `payment_intent.created` arrived after `payment_intent.succeeded`.
- **Full cycle through the application.** Done on 2026-12-13, with the application and `stripe listen` running locally. A reservation created the session on the club's account, with the club's VAT rate. After a test card payment, the webhook handled the club's `checkout.session.completed` and the reservation became `ACTIVE`. Canceling it as the club refunded the payment on the club's account, and the webhook handled `refund.created` and `refund.updated`, leaving the payment `REFUND_CONFIRMED`. The events came with `2026-10-28.endive`, the account's default version, also when retrieved from the API, and the application, on `2026-11-18.endive`, handled them correctly.

### Not verified

- Whether the invoicing software can read the payments of a club's connected account, above all when the club has no full Dashboard.
- Whether `/v2/core/accounts` and `/v2/core/account_links` need a preview API version: Stripe's guide uses `2026-11-18.preview`, and the project uses `2026-11-18.endive`. The test club was created from the CLI, and it is not known which version the CLI sent, so this is still open for the application's code. Embedded onboarding's Account Session is still in v1 (`/v1/account_sessions`).
- Connect's pricing for each configuration.
- Whether a club that already has a Stripe account can link it, or Accounts v2 always creates a new one. The first onboarding screen offers "Have a Stripe account? You can use the same email address", but this was not tried.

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
| `STRIPE_SECRET_KEY` | Restricted key `rk_test_…` | Dashboard → API keys → restricted key `court-booking-local-connect` |
| `STRIPE_TAX_RATE_ID` | VAT rate id `txr_…` on the test club's connected account (not a secret): a session on the club's account rejects the platform's | Dashboard → Tax rates, on the club's account |
| `STRIPE_CONNECTED_ACCOUNT_ID` | Test club's connected account id `acct_…` (not a secret) | Dashboard → Connect → Connected accounts |
| `STRIPE_WEBHOOK_SECRET` | `whsec_…` secret from the Stripe CLI on this machine | `stripe listen --print-secret` |

### Restricted key `court-booking-local-connect`

Created on 2026-12-12 with "Custom permissions", no template. It replaces `court-booking-local`, which had the same permissions but only in the platform account.

Each permission has two levels: "In your account" for the platform account, and "In connected accounts" for calls made on behalf of a club's connected account (`Stripe-Account` header). Without the second one, a call on a connected account fails with `more_permissions_required`. The "In connected accounts" column showed up when creating a new key, not when editing the old one.

| Permission | In your account | In connected accounts |
| --- | --- | --- |
| Checkout Sessions | Write | Write |
| Charges and Refunds | Write (Stripe groups charges and refunds into a single permission) | Write |
| PaymentIntents | Read | Read |
| Tax Rates | Read | Read |

Verified so far:

- In the platform account, the full flow, including on-the-fly pricing with `price_data` (with `court-booking-local`, on 2026-11-12).
- In the "Club JC" connected account, the full cycle: reading the club's VAT rate, creating the session with `price_data`, retrieving it after the payment, and creating and retrieving the refund (on 2026-12-12, see "Tested in the sandbox").

Each environment (local, staging, CI) has its own key, so that one can be revoked without affecting the others.

### VAT rate

- `display_name: IVA`, `tax_type: vat`, 21 %, `inclusive: true`, country ES. The 21 % is provisional until the accounting firm confirms the rate.
- The percentage and the "inclusive" setting cannot be changed. To change the rate, create a new one, archive the previous one and update `STRIPE_TAX_RATE_ID`.
- The "Type" field in the Dashboard form fills in the visible name (`display_name`), not `tax_type`. `tax_type` was set with the CLI: `stripe tax_rates update <txr_id> -d display_name=IVA -d tax_type=vat`.

### Stripe CLI

- Connected to the sandbox with `stripe login`. The developer does this, because it is their session. The authorization expires after 90 days; it is renewed by running `stripe login` again.
- To check which account it is connected to: `stripe whoami --format json`.
- `stripe listen` receives the sandbox events. With `--forward-to localhost:3000/<webhook path>` it forwards them to the backend.
- Since version 1.55.10, `stripe listen` needs the events to receive: `--events` with a list, `--all-snapshot` or `--all-thin`. Without them it fails with "must specify events to forward". The project lists the four events the webhook handles.
- By default `stripe listen` receives the events of the platform and of its connected accounts (`--events-from all`). `--events-from @accounts` receives only those of the connected accounts. Connect events are forwarded to `--forward-connect-to`, which by default is the same URL as `--forward-to`.
- To act on a club's connected account from the CLI: `--stripe-account=acct_…`.
- `--live` is never used.

### Webhook events

- The webhook processes `checkout.session.completed`, `refund.created`, `refund.updated` and `refund.failed` of the club's connected account. Any other event is acknowledged and ignored.
- An event of any other account is acknowledged, ignored and logged as a warning with its ids (`eventId`, `eventType`, `account`). That includes the platform's own events, which come without `account`. A warning for every event is the sign of a wrong `STRIPE_CONNECTED_ACCOUNT_ID`: no payment would be confirmed.
- `stripe listen --events checkout.session.completed,refund.created,refund.updated,refund.failed` forwards these events, the connected accounts' included (`--forward-connect-to` defaults to the `--forward-to` URL), so nothing else has to be configured locally; the platform's own events of these types show the warning. The webhook endpoint created in the Dashboard for any other environment must listen to events on connected accounts and be subscribed to these four events.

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
