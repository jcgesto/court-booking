# Data protection

Data protection decisions (GDPR and LOPDGDD) that affect the design and the code. This is not legal advice: the legal texts and the record of processing activities are prepared separately (for example, with the AEPD's Facilita RGPD tool).

The code rules derived from this document are in `.claude/rules/personal-data.md`.

## Roles

- **Data controller**: the company that owns the club. For now it is the same entity as the platform; see `docs/payments.md`.
- **Data processors**: the hosting and the database, the email service and the invoicing software. Each one requires a data processing agreement (usually their standard DPA).
- **Stripe**: partly a processor (it processes the payment) and partly a controller in its own right (fraud prevention, legal obligations). This is covered by its data processing agreement and by mentioning it in the privacy policy.
- **Hosting**: in the EU, choosing the provider that is easiest to manage. For all providers, prefer the EU region to avoid international transfers.

## Data collected

Only these. **Any new field must be justified here before it is added.**

| Data | Purpose | Required? |
| --- | --- | --- |
| Name | Identify the reservation at the court | Yes |
| Email | Reservation confirmation, management link and communications about it | Yes |
| Phone | Reservation management: notifying the customer of issues (court unavailable, rain…) | Yes |
| Declaration of legal age | Proof that the customer declared they are of legal age (date and time of the declaration) | Yes |

- Payment data (card, etc.) is entered by the customer in Stripe and never passes through the platform.
- If the customer asks for a full invoice, the tax ID (NIF) and the address are handled by the invoicing software, not by our database.

### Phone

- It is ordinary personal data, just like the email: it does not require different handling.
- It involves three things: mentioning it in the privacy policy with its purpose, storing it in a normalised format (E.164) and applying the same rules as the rest (kept out of logs and out of Stripe metadata).
- It is required because it is necessary to manage reservations. The privacy policy must state it with that purpose.
- Using it for marketing communications (SMS, WhatsApp) requires separate consent.

## Where personal data lives

- Personal data lives in **a single place**: a customer entity with its id. Reservations reference that id and never copy the name, email or phone.
- This way, erasing or anonymising a person is done in a single record, and their reservations remain as anonymous data.

## Rules for the code

- **Minimisation**: only the fields in the table above.
- **Stripe metadata**: only the `bookingId`, never personal data.
- **Logs**: never personal data. Stripe webhooks carry email, name and sometimes address: the full event is not dumped, only ids and types (`event.id`, `event.type`, session or payment ids). Errors are logged whole through Nest's logger, and the application's logger (`SafeConsoleLogger`, in `src/shared/infrastructure/logging/`) writes each one with only what carries no personal data: its name and stack frames, plus the codes of a database or Stripe error and the message of a domain error, whose text the project writes.
- **Errors**: error messages and exceptions do not include personal data either.
- **Development and tests**: always made-up data and Stripe in test mode. Real production data is never copied.
- **Emails to the customer**: they carry the customer's name and email and, in the confirmation, the reservation's access token. They are sent through `@nestjs/mail` (`src/shared/infrastructure/email/email.module.ts`) and never logged. In development they are written as `.eml` files to `var/mail`, which git ignores, and can be opened with any mail client; tests keep them in memory (`InMemoryMailTransport`). No production transport is configured yet.

## Reservation without registration

- Reservations are made without an account, providing only the data in the table. The customer has no password.
- The reservation confirmation email includes a management link. That link opens a frontend page where the customer can view the reservation and cancel it.
- The link carries a **secret token associated with that reservation**, which is what authorises the customer to manage it. Knowing the reservation id is not enough: if it were, anyone could cancel or view other people's reservations by changing the id in the URL.
- Someone entering another person's email is a risk inherent to reserving without registration. The link only reaches whoever controls that email, which limits the damage.
- Pending when modelling: whether two reservations with the same email are the same customer or different customers.

## Administrators

- There is one set of endpoints for customers and another, protected by authentication, for administrators. There is no role hierarchy.
- Administrators manage courts and reservations: they can create reservations without going through the payment gateway and cancel them.
- Administration actions are logged (who, what and when, with ids and without personal data), as a security measure and to be able to respond to an incident.
- Administrator accounts are personal data too: they are included in the record of processing activities.

## Legal age

- Minors cannot make reservations.
- During the reservation, the customer declares they are **of legal age (18)** with a checkbox, and the time of the declaration is stored. The age of 18 is a deliberate decision: it is not lowered to 14 for now.
- Why 18 and not 14: 14 is the age of consent for data processing in Spain, but reserving involves entering into a contract and paying, and that requires being of legal age.
- It is a reasonable due-diligence measure, not age verification.

## Information for the customer (privacy policy)

- The privacy policy is shown **where the data is collected**: the frontend reservation form or, while there is no frontend, the Stripe Checkout page.
- **Acceptance checkbox in Stripe Checkout** (checked against the Stripe documentation):
  - With `consent_collection: { terms_of_service: 'required' }`, Checkout shows a mandatory checkbox. Its text is customised with `custom_text.terms_of_service_acceptance.message`, which supports Markdown links.
  - First, the terms URL must be configured in the Stripe account's public details. If the privacy policy URL is also configured there, Checkout links to it automatically.
  - **It requires an activated account.** In a sandbox of a non-activated account, the public details cannot be edited ("Business details" asks you to activate the account), so `consent_collection` cannot be used. In development the payment is tested without the checkbox, and it is added once the account is activated and the real terms and privacy URLs exist. See `docs/payments.md`.
  - When the payment completes, the session contains `consent.terms_of_service = 'accepted'`.
  - **There is only one checkbox.** Checkout custom fields are text, dropdown or numeric, not checkboxes. That is why the declaration of legal age has to go in the text of that same checkbox (for example: "I accept the [terms] and declare that I am over 18"), or in a form of our own before Checkout.
  - Stripe does not allow the custom text to contradict or make ambiguous the text that Checkout generates.
- The recommended approach is a brief first layer next to the form (controller, purpose, rights and link) and the full text linked.
- The backend does not show it, but it must make it possible to show it. The policy URL is configuration, not code.
- No consent checkbox is needed for the reservation: the legal basis is the performance of the contract, and providing the information is enough.
- **Marketing communications**: they need a separate, unticked checkbox. There is an exception for existing customers with similar products, provided they are offered the option to unsubscribe. Out of scope for now.

## Retention and erasure

- **Invoices**: kept for several years due to a legal obligation (4 under the Ley General Tributaria and 6 under the Código de Comercio). They live in the invoicing software.
- **Reservations**: retention period still to be decided. Once the period ends, they are anonymised.
- **Erasure request**: the customer is anonymised. Whatever there is a legal obligation to retain is not deleted.
- **Customer rights** (access, rectification, erasure, objection, portability): must be answered within one month. At first they are handled manually, by email; there is no need to build endpoints yet.

## Security

- HTTPS and secrets in environment variables.
- Database with encryption at rest (provided by the provider) and backups.
- Administration endpoints protected by authentication.
- **Security breaches**: notified to the AEPD within 72 hours at most. A procedure is needed, and the logs and the administration action log help detect them.

## Cookies

- If there are only technical cookies (session), no cookie banner is needed.
- Stripe Checkout is hosted on Stripe's domain, so its cookies are not ours.
- If analytics are added, a banner and consent will be needed.

## Pending

- Retention period for reservations.
- Hosting, email and invoicing providers (all with an EU region and a DPA).
