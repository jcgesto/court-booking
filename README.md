# court-booking

[![CI](https://github.com/jcgesto/court-booking/actions/workflows/ci.yml/badge.svg)](https://github.com/jcgesto/court-booking/actions/workflows/ci.yml)

Backend for renting courts: a customer books a court for a time slot and pays for it online. It starts with tennis and other racket sports, but the model is generic: any surface rented by the slot.

This is a personal project under development. It is not ready for production yet: see the [issues labelled `blocks-production`](https://github.com/jcgesto/court-booking/issues?q=is%3Aissue+is%3Aopen+label%3Ablocks-production).

## What it does

**For customers** (no account needed):

- See the courts and which slots of a day are taken.
- Book a slot. The court is held for 10 minutes while the customer pays on Stripe's payment page; if the payment does not arrive in time, the reservation expires and the court is free again.
- Get a confirmation email with a private link to their reservation.
- View their reservation and cancel it up to 24 hours before it starts. Canceling refunds the payment in full.

**For the club** (administration):

- Create courts, with their price per slot and opening hours.
- Cancel any reservation, at any time, with a full refund.

**Behind the scenes:**

- Stripe notifies payments and refunds by webhook, and the reservation follows them.
- A job runs every minute to expire the reservations whose hold has ended.
- Personal data is kept to the minimum and never written to the logs (GDPR).

There is no frontend in this repository: it is a REST API. Stripe runs in test mode only and never makes real charges.

## Technologies

- **Runtime and language:** Node.js 26 and TypeScript (strict mode, ESM).
- **Framework:** NestJS 12.
- **Database:** PostgreSQL 18 in Docker, with Drizzle ORM and drizzle-kit for migrations.
- **Payments:** Stripe (Checkout, webhooks and refunds).
- **Email:** `@nestjs/mail`. In development, emails are written as files to `var/mail`.
- **Validation:** Zod.
- **Tests:** Vitest, with Supertest for the e2e tests.
- **Code quality:** oxlint, with project rules that enforce the layer boundaries, and Prettier.
- **Package manager:** pnpm.
- **CI:** GitHub Actions.

The code follows domain-driven design (DDD): one module per context, split into `domain`, `application`, `infrastructure` and `presentation` layers.

## Running it locally from scratch

### Requirements

- Node.js 26 and pnpm 12.
- Docker (Docker Desktop on Windows or macOS), for PostgreSQL.
- The [Stripe CLI](https://docs.stripe.com/stripe-cli), to receive payment events on your machine.
- A Stripe account. It does not need to be activated: everything runs in a sandbox, in test mode.

### 1. Get the code and install the dependencies

```sh
git clone https://github.com/jcgesto/court-booking.git
cd court-booking
pnpm install
```

### 2. Prepare the Stripe sandbox (once)

The application charges on a club's Stripe connected account, so the sandbox needs Connect and a test club. In the Stripe Dashboard, inside a sandbox:

1. Enable **Connect**, choosing "Your merchants collect payments directly".
2. Create the **test club's connected account** and complete its onboarding with Stripe's test data, until `card_payments` is `active`.
3. Create a **restricted key** with these permissions, each one both "In your account" and "In connected accounts": Checkout Sessions (Write), Charges and Refunds (Write), PaymentIntents (Read) and Tax Rates (Read). The "In connected accounts" column only shows up when creating a new key, not when editing one.
4. Connect the Stripe CLI to the sandbox: `stripe login`.
5. Create the **tax rate on the club's account**, not on the platform's: VAT, 21 %, inclusive, country ES. A payment on the club's account rejects the platform's rate.

   ```sh
   stripe tax_rates create --stripe-account <acct_…> -d display_name=IVA -d tax_type=vat -d percentage=21 -d inclusive=true -d country=ES
   ```

The details, how the test club was created and why each permission is needed, are in "Stripe Connect" and "Stripe setup" in [docs/payments.md](docs/payments.md).

### 3. Create the `.env` file

Copy `.env.example` to `.env` and fill it in:

| Variable | Value |
| --- | --- |
| `STRIPE_SECRET_KEY` | The restricted key from step 2 (`rk_test_…`) |
| `STRIPE_TAX_RATE_ID` | The id of the tax rate on the club's account from step 2 (`txr_…`) |
| `STRIPE_CONNECTED_ACCOUNT_ID` | The id of the test club's connected account from step 2 (`acct_…`) |
| `STRIPE_WEBHOOK_SECRET` | The output of `stripe listen --print-secret` (`whsec_…`) |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Any values you choose. They create the database user the first time the container starts |
| `POSTGRES_HOST`, `POSTGRES_PORT`, `LOCAL_TIME_ZONE`, `FRONTEND_BASE_URL` | Already filled in; leave them as they are |

`.env` holds secrets: it is ignored by git and must never be committed.

The PostgreSQL credentials are only read the first time, when the database is created. Changing them later in `.env` does not change them in the database: see "Credentials" in [docs/database.md](docs/database.md).

### 4. Start PostgreSQL and create the tables

```sh
docker compose up -d --wait
pnpm db:migrate
```

The first command starts PostgreSQL and waits until it accepts connections. The second applies the migrations in `drizzle/`. The data is kept in a Docker volume, so it survives stopping the container (`docker compose stop`).

### 5. Start the application

```sh
pnpm start:dev
```

It listens on http://localhost:3000, which answers `Hello world`, and restarts on every change to the code.

### 6. Receive Stripe's events

In a second terminal, and keep it running:

```sh
stripe listen --events checkout.session.completed,refund.created,refund.updated,refund.failed --forward-to localhost:3000/stripe/webhook
```

It forwards the events the webhook handles, those of the club's connected account included.

Without it, payments are never confirmed: the reservations stay pending until they expire.

To pay on Stripe's page, use [Stripe's test cards](https://docs.stripe.com/testing), for example `4242 4242 4242 4242` with any future date and any CVC.

Emails are not sent: they are written as `.eml` files to `var/mail`, and can be opened with any mail client.

### 7. Run the tests

```sh
pnpm test:unit
pnpm test:int
pnpm test:e2e
```

The unit tests need nothing else. The integration and e2e tests need the PostgreSQL container running. They create their own database (`<POSTGRES_DB>_test`) on every run, so they never touch your development data.

## Scripts

| Script | What it does |
| --- | --- |
| **Application** | |
| `pnpm start` | Starts the application |
| `pnpm start:dev` | Starts it and restarts it on every change |
| `pnpm start:debug` | Like `start:dev`, with the Node debugger enabled |
| `pnpm build` | Compiles to `dist/` |
| `pnpm start:prod` | Runs the compiled application from `dist/`; run `pnpm build` first |
| **Code quality** | |
| `pnpm check` | Type-checks with `tsc`, without compiling |
| `pnpm lint` | Lints with oxlint, including the layer rules and the format (`@stylistic` rules) |
| `pnpm format` | Formats the TypeScript with oxlint's fixes; Prettier only formats Markdown, JSON and YAML |
| **Tests** | |
| `pnpm test` | Unit, integration and e2e tests, in that order; needs the PostgreSQL container |
| `pnpm test:unit` | Unit tests (`*.spec.ts`) |
| `pnpm test:watch` | Unit tests, rerun on every change |
| `pnpm test:cov` | Unit tests with a coverage report |
| `pnpm test:debug` | Unit tests with the Node debugger, one file at a time |
| `pnpm test:int` | Integration tests against PostgreSQL (`*.int-spec.ts`) |
| `pnpm test:e2e` | The whole application against PostgreSQL (`*.e2e-spec.ts`) |
| **Database** | |
| `pnpm db:generate` | Generates a migration from the changes to the schema |
| `pnpm db:migrate` | Applies the pending migrations |
| `pnpm db:check` | Checks that the migrations are consistent |
| `pnpm db:check:schema` | Checks that every change to the schema has its migration |
| `pnpm db:studio` | Opens Drizzle Studio, a database viewer in the browser |

To run a single test file: `pnpm exec vitest run <path>`.

## Continuous integration

Every pull request to `master` and every push to `master` run two jobs on GitHub Actions: one with formatting, lint, types, unit tests and build, and one with the migrations (consistent, and in sync with the schema), integration and e2e tests against a throwaway PostgreSQL. See [.github/workflows/ci.yml](.github/workflows/ci.yml).

## Documentation

The project's decisions are written down in `docs/`. Each document has a Spanish version (`.es.md`); the English one is the source of truth.

| Document | What it covers |
| --- | --- |
| [Architecture](docs/architecture.md) | Layers and the dependency rule, entities and value objects, file names, testing strategy, dates and times, concurrency |
| [Database](docs/database.md) | PostgreSQL container, Drizzle, migrations, how the integration tests use the database |
| [Reservation flow](docs/reservation-flow.md) | How a reservation is made and paid: holding the court, payment, states |
| [Refund flow](docs/refund-flow.md) | How a reservation is canceled and refunded |
| [Payments](docs/payments.md) | Payment requirements and Stripe setup |
| [Reservation access token](docs/reservation-access-token.md) | How a customer without an account gets access to their reservation |
| [Data protection](docs/privacy.md) | GDPR decisions that affect the design and the code |
| [Pull requests](docs/pull-requests.md) | What to check before opening one, its title and its description |
| [Review](docs/review.md) | What a review checks, and which changes the user must look at closely |
| [Pending work](https://github.com/jcgesto/court-booking/issues) | The repository's issues, with their status and priority as labels |

`CLAUDE.md`, `AGENTS.md` and `.claude/` hold the instructions for the AI coding agents that work on the repository.

## License

Personal project, with no license: all rights reserved.
