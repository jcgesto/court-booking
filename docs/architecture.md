# Architecture

How the code is organised following DDD in NestJS. This document sets the generic structure; the specific entities, aggregates and use cases are decided when modelling each context.

## Language

The project's official language is **English**. Code (file names, types, variables, functions), comments, error and lint messages, and documentation are written in English.

Each document in `docs/` exists in two versions:

- `<name>.md` in English. This is the reference version.
- `<name>.es.md` in Spanish. It is a translation of the English one; its links to other documents point to the `.es.md` versions.

A change to a document updates both versions in the same commit. If they disagree, the English one wins.

## Contexts

- Code is grouped by **context** (bounded context): a part of the business with its own language and model. Each context is a Nest module in `src/<context>/`.
- Code is not grouped by file type (all controllers together, all services together…).
- `src/shared/domain/` is the shared kernel: the minimum common to all contexts (base classes for aggregate, value object, domain event…).
- `src/shared/infrastructure/` is shared technical infrastructure. It is not a context: it has no business model, and every context uses it.
  - `database/`: the Drizzle connection; see `docs/database.md`.
  - `email/`: configures `@nestjs/mail` once for the whole application (sender and transport); see "Emails to the customer" in `docs/privacy.md`.
  - `logging/`: the application's logger, which writes errors without personal data; see "Logs" in `docs/privacy.md`.

## Layers of a context

```
src/<context>/
  <context>.module.ts    ← wiring: which adapter is injected into each port
  domain/                ← business rules: aggregates, entities, value objects, events, errors
  application/           ← use cases: orchestrate the domain
  infrastructure/        ← outbound adapters: persistence, external services
  presentation/          ← inbound adapters: HTTP controllers, external notifications, input validation
```

## Ports and adapters

This is how business is kept separate from technology: the business says **what** it needs; the technology works out **how**.

### Port

- A **contract** that an inner layer (`domain` or `application`) defines to describe something it needs from outside, **without saying how it is done**. For example, "save and retrieve an aggregate" or "request something from an external service".
- It is declared as an **abstract class** (`export abstract class CourtRepository { abstract save(…): Promise<void> }`), not as an `interface`. An interface disappears at compile time and Nest could not use it for injection; the abstract class exists at runtime and serves as a token. This way the use case receives the port by its type, without `@Inject`, and the domain still does not import Nest.
- It is expressed **in the language of the domain**: it receives and returns its own types, never types from a library or a provider. The same goes for its names and comments: they say what the system needs, not how a provider does it.
- Inner layers only know the port, never its implementation.
- It is designed around what the system needs today, not to fit hypothetical technologies or providers. If what is behind it changes one day, the port can change: what matters is that the change stays confined to the port, its adapters and the use cases that use it.

### Adapter

- The **concrete implementation** of a port with a technology (a database, an external service…). It translates between the language of the domain and that of the technology.
- Internally it is organised however suits it: for example, a facade that implements the port by delegating to small services, one per operation.
- There are adapters in both directions:
  - **Outbound**: the system requests something from outside (persistence, external services). They implement a port. They live in `infrastructure/`.
  - **Inbound**: something from outside calls the system (an HTTP request, a notification from an external service). They translate the call and run a use case. They live in `presentation/`.

### Mappers

A persistence adapter translates between rows and entities with mappers (`<entity>.mapper.ts`, in `infrastructure/`). There is **one mapper per table**, and it is the only place that knows how to translate that table, in both directions.

- **`toDomain` composes.** It receives its row with the children nested (as a query with `with` returns them) and **delegates each child to the child's mapper**: `courtMapper` calls `reservationMapper`, which calls `customerMapper`. It never reads the child's columns by hand.
- **`toPersistence` does not compose.** It returns only its own table's row. If the row needs a foreign key the entity does not hold (for example the parent's id), it receives it as a parameter: `customerMapper.toPersistence(customer, reservationUuid)`.
- **The repository flattens the aggregate.** It walks the aggregate, collects each table's rows with its mapper, and writes them in foreign key order inside the transaction.

Why:

- **The shapes differ.** The domain is a tree: a parent's `restore` needs its children already built, so reading composes. The database is flat, one row per table linked by foreign keys, and Drizzle has no nested inserts, so writing does not.
- **One place per table.** A new column is added in a single mapper. If the parent mapper translated the child's columns itself, there would be two translations of the same table that could drift apart.
- **Reuse.** The same table can appear in other queries or aggregates, and its mapper serves all of them.

### Wiring

- `<context>.module.ts` decides which adapter is injected into each port: `{ provide: CourtRepository, useClass: DrizzleCourtRepository }`.
- Whoever receives the port imports it with a normal `import`, not with `import type`: Nest needs the class at runtime to know what to inject.
- Switching technology, or using a fake adapter in tests, does not touch the domain or the use cases.

### What it is for

- Testing the domain and the use cases without a database or external services.
- Keeping the types and vocabulary of libraries and providers from leaking into the domain.
- Having everything that depends on each technology in a single place.

## Entities and value objects

Pattern agreed for the whole domain:

- **An entity never exists in an invalid state.** No empty constructors with getters and setters (anemic model).
- **Private constructor.** From outside it can only be created through two static methods:
  - **`create`**: a new instance. It generates the identifier, applies the creation rules and records the corresponding events.
  - **`restore`**: rebuilds an instance that already existed, from persistence. It does not apply creation rules or record events. **Only the mappers in `infrastructure/` use it.**
- **An entity has exactly those two factories.** A new way of creating it (a reservation paid at the desk, say) is a parameter of `create`, not another factory method named after the case. With one door, the creation rules live in one place, and factories do not multiply to suit each caller. Other static methods are allowed, but they do not build the entity. The `architecture/entity-built-by-create-or-restore` lint rule checks it in `*.entity.ts` files: `new <Entity>(…)` may appear only inside `create` and `restore`, and no other code calls the entity's own `create` or `restore` (`static createActive() { return Reservation.create(…) }`). Its limits: it relies on the `.entity.ts` suffix and on the class name, so it does not see a subclass or an alias of the class.
- **Invariants are checked in the constructor.** They are the rules that must always hold, so they apply on both paths. `restore` cannot produce an impossible state, and corrupt data in the database fails on load instead of spreading.
- **No public setters.** State changes only through methods with business names, which check their rules. Reading is allowed (`readonly` or getters).
- **Validation is split:**
  - each **value object** validates its own data when created;
  - the **entity**, the consistency between its data;
  - the **aggregate root**, the rules over the whole.
- **Value objects have only `create`, and the mappers use it too.** A value object has no identity or history to rebuild, so `restore` is only for entities, and loading from the database validates again. If the database returns a different format from the one `create` accepts, the mapper adapts it. The cost: if a rule becomes stricter, rows saved under the old rule fail to load, so the change needs a data migration.
- **Business formats are validated in the domain, not in `presentation`.** The input schema (Zod) checks only the shape of the request: that the fields exist, their basic type and, at most, a length. Whether an email, a phone number or a reservation date is valid is a business rule; its value object checks it and the schema does not duplicate it.
- **Input schemas are tested through the endpoint, not with unit tests.** A schema that only checks shape would mostly be testing Zod. An e2e test that sends a malformed body and expects a 400 checks the schema and also that the pipe is wired in the controller, which is what can actually break. A schema gets its own unit tests (`safeParse`, checking `error.issues`) only when it has logic of its own: `transform`, `refine`, fields that depend on each other, discriminated unions.
- **Identifiers have their own type per entity** (*branded type*: `type ClaimId = Id<'ClaimId'>`, a `string` branded only in the type system), and the domain generates them when creating the instance, not the database. This way the compiler prevents swapping ids of different entities. **Provisional decision, to be confirmed later** (see "Pending decisions").
- Pending: a lint rule that prevents calling `restore` outside `infrastructure/` (to try with oxlint's `no-restricted-properties`).

## Errors

The domain and the application throw errors that say **what happened**, never how to answer it. Each inbound adapter decides what to do with them: the HTTP API turns them into a status code, while a webhook or a scheduled job may handle the same error differently.

- **Every expected error extends `DomainError`** (`src/shared/domain/domain.error.ts`), a plain TypeScript class with a stable, machine-readable `code` (`COURT_NOT_FOUND`). The `code` never changes once published; clients branch on it, not on the message.
- **The domain and the application never throw Nest's HTTP exceptions** (`NotFoundException`…). The domain could not import them anyway, and they would decide the HTTP answer for every caller, including those that are not HTTP.
- **Where they live:** next to what throws them, in `<name>.error.ts` files. Domain errors in `domain/<aggregate>/` (or `domain/shared/`); errors raised by use cases, such as "not found" or "already exists", in `application/errors/`.
- **Granularity:**
  - **Invalid data** (a value object, or the consistency between an entity's data): one class per value object or entity, whose message says what failed (`InvalidReservationDateError`). The client only needs to know which data is wrong.
  - **Business rules and state conflicts:** one class per rule (`ReservationOverlapError`), so each rule has its own `code`.
- **The message reaches the client.** It is written in English and never includes personal data (see `.claude/rules/personal-data.md`); an identifier is fine.
- **The message says what failed and with which value, never a value or a rule defined elsewhere**: copied, it goes stale when the original changes. `Invalid slot duration: ${minutes} minutes.`, not `The slot duration must be 15, 30 or 60 minutes`, which would still say so after a 45 was allowed. The values received are interpolated. The `architecture/no-number-in-error-message` rule of oxlint rejects a digit in the fixed text of an error's message in `domain/` and `application/`: in `super(…)` inside a class whose name ends in `Error`, and in the first argument of `new …Error(…)`. It does not see a rule written in words (`on the hour or half-hour`): that is left to review.
- **The data of what happened goes in `readonly` properties** (`CancellationDeadlinePassedError` carries `requestedAt` and `deadline`), so whoever needs it, such as a test or a log, reads it from them and not from the message. Only data someone uses is added, and, like the message, it never includes personal data.
- **Unexpected failures are not `DomainError`s**: configuration errors, bugs, a database that is down. They stay as `Error` and the API answers 500.
- **Every expected error is mapped, 5xx included.** An inconsistency in the stored data that the domain or a use case detects (`ReservationWithoutPaymentError`) is a `DomainError` mapped to 500 in the context's `.http-status.ts`, not left unmapped. `DomainErrorFilter` logs the mapped errors with a 5xx status (their code and message), since Nest's filter does not log an `HttpException`; 4xx errors are not logged.

### Translation to HTTP

- **Each context declares its HTTP contract** in a table in its `presentation/http/` (`reservations.http-status.ts`): error class → status. The table is looked up with `instanceof`, so an intermediate class can be mapped with a single line if it grows too much.
- **`DomainErrorFilter`** (`src/shared/presentation/http/domain-error.filter.ts`) receives the tables of all contexts and is registered in `configureApp`, so `main.ts`, the e2e tests and the controller tests all use it. It turns a mapped error into an `HttpException` with its status and its `code` as `errorCode`, and hands it to Nest's base filter, so every error response has the same shape, Zod's 400s included:

  ```json
  { "statusCode": 409, "message": "Reservation overlaps with an existing reservation.", "error": "Conflict", "errorCode": "RESERVATION_OVERLAP" }
  ```

- **A `DomainError` missing from the table** is handed to Nest's filter unchanged: 500, and it is logged.
- **Controllers do not catch errors.** Only an inbound adapter that needs a different answer catches the errors it cares about: for example, a webhook that acknowledges an event that will never succeed, so the provider stops retrying.
- **Statuses are written with `HttpStatus`** from `@nestjs/common`, never as number literals: in `@HttpCode(…)`, in the contexts' tables and in the tests (`.expect(HttpStatus.CREATED)`). Test names name the status through the enum too (`` `should answer ${HttpStatus.BAD_REQUEST}…` ``), although the test output prints the number. The custom rule `architecture/http-status-by-name` (oxlint JS plugin in `tools/oxlint/architecture.plugin.js`, tested in `architecture.plugin.spec.ts`) rejects a number literal as the first argument of `@HttpCode(…)` and of any `.expect(…)` call. It does not see test names or other places, such as a `statusCode` in an expected body: those are left to review.
- **Status criteria:**

| Status | When |
| --- | --- |
| 400 | Invalid data: a value object or the consistency of an entity's data |
| 404 | What was asked for does not exist |
| 409 | It conflicts with the current state or breaks a business rule: already exists, already canceled, slot taken, outside operating hours |

### Known limitation: invalid stored data answers 400

Loading from the database validates again (see "Entities and value objects"): value objects are built with `create` in the mappers, and `restore` checks the invariants. If a stored row breaks a rule (because the rule became stricter after it was saved, or the row was edited by hand), the load throws the same `DomainError` as invalid input, and the client receives a **400 for data that is our fault**, when it should be a 500 that gets logged.

Accepted for now. The fix considered: the repository wraps any `DomainError` thrown while mapping the aggregate into an error that is not a `DomainError` (for example `InconsistentStoredDataError`, with the original as `cause`), so the filter does not map it.

## Concurrency

When two requests modify the same aggregate at the same time, **pessimistic locking** is used:

- **The use case takes the lock** at its start, with `LockManager.withLock(key, work)` (`src/shared/application/lock.manager.ts`). Loading, deciding and saving all go inside `work`.
- `withLock` opens **a transaction that spans the whole use case** and takes a **transaction-level advisory lock** on the key (`pg_advisory_xact_lock`). Whoever asks for the same key waits until that transaction ends. The lock is released on commit or rollback, never by hand.
- The key identifies **the aggregate**: `court:<uuid>`. Each context builds its keys with a function in `application/<context>.lock-key.ts` (`courtLockKey`), so no use case writes a key by hand, and searching for the function shows who locks the aggregate. Operations on different aggregates do not wait for each other.
- **Repositories know nothing about locks.** Their methods are the usual ones (`findByUuid`, `save`), and they join the transaction in progress through `TransactionManager` (`src/shared/application/transaction.manager.ts`) without receiving it as a parameter. Outside a transaction, `save` opens its own.
- Whoever was waiting sees, on loading, what the other one saved. This relies on PostgreSQL's default isolation level, **`READ COMMITTED`**, where each query sees what was committed before it started. With `REPEATABLE READ` the second one would fail with a serialization error instead.
- **Optimistic locking is not used** (`version` column). It was ruled out so that a concurrent request waits, instead of failing with a conflict that forces a retry.

Why the use case takes the lock, and not the repository: locking the root row with `SELECT … FOR UPDATE` inside a repository method (`findByUuidForUpdate`) was considered and ruled out. The lock would be a side effect hidden in which method was chosen: reading the use case would not show that it locks, and a use case that called `findByUuid` would skip the lock silently. With `withLock`, the lock is a visible line at the start of the use case.

Adapters (`src/shared/infrastructure/database/`):

- `DrizzleTransactionManager` keeps the transaction in progress in an `AsyncLocalStorage`, per process and per call chain. A transaction is one PostgreSQL connection, which never leaves the instance that opened it, so several instances need no shared store. The locks themselves live in PostgreSQL and are shared by every instance.
- `PostgresLockManager` hashes the key to the 64-bit integer the lock needs (`hashtextextended`). Two keys with the same hash only make one wait without need; they never let both in.
- `DatabaseModule` is global and provides both, so every context shares the same store.

Usage rules:

- **The lock only protects whoever takes it.** Every use case that modifies the aggregate must take it, with the same key.
- **The lock lasts as long as the transaction**: all the work that needs it goes inside `withLock`. An advisory lock outside a transaction would have to be released by hand; that is why `withLock` always opens one, or joins the one in progress.
- **Input is validated before the lock**: the value objects and entities built from the input are created before `withLock`, so invalid input never waits or blocks.
- **Short transactions, with no calls to external services** (Stripe, email…) while the lock is held. First the transaction is committed and then the external service is called. The `architecture/no-gateway-call-inside-lock` rule rejects a call to a `*Gateway` member inside the function passed to `withLock`, written there or in a method of the same class it calls (`this.sendConfirmation()`). It recognizes gateways by name, so every port to an external service ends in `Gateway`. It does not see a call made through a function of another class or file.
- **Maximum wait time** (`lock_timeout`), so that a long wait returns an error instead of leaving the request hanging. Each transaction sets it with `SET LOCAL`, and it applies to advisory locks too (checked). For now the value is a provisional `5s`, and the error is not translated, so it answers 500 (see "Pending decisions").
- **The concurrency test** (`reserve-court.use-case.int-spec.ts`) runs two simultaneous reservations of the same slot and checks that only one gets in. It delays the court read so that, without the lock, both read before either saves. Without the delay the first call can finish before the second one starts, and the test passes even without the lock (checked by removing it).

## Dates and times

There are two kinds of values, and each has its own type:

| Kind | Examples | Domain type | Column |
| --- | --- | --- | --- |
| **Instant**: an absolute moment | `created_at`, `updated_at`, `expires_at` | `Date` | `timestamp` with `withTimezone: true` |
| **Club's local wall-clock time** | a reservation's start and end | `Temporal.PlainDateTime` | `timestamp` without time zone, read with `mode: 'string'` |

Operating hours are also local wall-clock time (`HH:MM:SS`), because "opens at 09:00" is a rule that repeats every day.

A court's operating hours are checked against the club's slot duration (their minute is a multiple of it, counted from each hour) only when the court is created, in `Court.create`, never when it is loaded. A change of the duration applies only from then on, and it must not stop a stored court from loading: the part of an interval that no longer holds a whole slot simply cannot be reserved.

Why reservations are local time and not instants:

- **A reservation is "18:00 at the club"**, not an absolute moment. Time zone rules are set by governments and change, sometimes at short notice (Mexico dropped daylight saving time in 2022). A UTC value saved months before would then point to the wrong local hour; the local time stays correct, and the instant is computed with the rules in force.
- It is the usual recommendation for future events fixed in local time (appointments, bookings, classes). Storing UTC is right for instants that have already happened.

Usage rules:

- **The time zone belongs to the club** (IANA identifier, for example `Europe/Madrid`), and it is not copied into each reservation. It is only needed to turn a local time into an instant: comparing with now, reminders, calendar exports. It will be obtained through a port, which reads configuration while there is a single club and the database when there are several. Not implemented yet.
- **`Date` is never used for local times.** It is always an instant, and reading it as a local time depends on the server's time zone (`toLocaleTimeString`, `new Date('2026-04-20T10:00')`).
- **Drizzle reads the column as a string** (`mode: 'string'`), so the value never goes through `Date`. PostgreSQL returns `2026-04-20 10:00:00`, and the mapper adapts it to the format `ReservationDate.create` expects.
- **Comparisons use `Temporal.PlainDateTime.compare`.** Temporal throws a `TypeError` with `<`, `>`, `<=` or `>=`, on purpose.
- **API format: `YYYY-MM-DDTHH:mm`**, with no offset or seconds. It is ISO 8601, unambiguous, sortable as text, and what `<input type="datetime-local">` produces. `ReservationDate` rejects `Z` and offsets instead of ignoring them, which `Temporal.PlainDateTime.from` would do silently.
- **The slot duration belongs to the club** (15, 30 or 60 minutes). The use cases read it through `GetClubSettingsQuery` and pass it to the domain as a `SlotDuration`, like `deadlineInHours`. A reservation's start and end must be consistent with it (their minute a multiple of the duration, counted from each hour), and `Court.reserveCourt` checks that only when the reservation is created, answering 409 (`ReservationTimesInconsistentWithSlotDurationError`). It is never checked when a reservation is loaded, and `ReservationDate` only checks the format and that the date exists: a change of duration applies only to the reservations made from then on, and must not make the stored ones impossible to load. Side effect accepted: after a change from 30 to 60, a stored reservation from 10:30 to 11:30 leaves 11:30–12:00 free, and nobody can reserve it.
- Temporal comes with Node 26 without flags. Its types are enabled with `"lib": ["ES2023", "esnext.temporal"]` in `tsconfig.json`.

## Dependency rule

Dependencies always point inwards:

```
presentation ──▶ application ──▶ domain ◀── infrastructure
```

| Layer | May import from | May not import from |
| --- | --- | --- |
| **domain** | Nothing except `shared/domain`. **No Nest, no Drizzle, no Stripe** | everything else |
| **application** | `domain` and a little Nest for injection (`@Injectable`) | `infrastructure`, `presentation` and concrete libraries (Drizzle, Stripe) |
| **infrastructure** | `domain` and `application` (implements their ports) and external libraries | `presentation` |
| **presentation** | `application`, and from `domain` only types, enums and errors | `infrastructure`; it never instantiates entities or invokes domain behaviour: that goes through a use case |

### Automatic check (oxlint)

The rule is checked with `no-restricted-imports` in `.oxlintrc.json`, by folder (`src/*/domain/**`, `src/*/application/**`, etc.). It applies in `pnpm lint` and in the hook that lints each edited file.

| Layer | Imports that raise an error |
| --- | --- |
| `domain` (and `shared/domain`) | folders `application`, `infrastructure` and `presentation`; packages `@nestjs/*`, `drizzle-orm`, `pg` and `stripe` |
| `application` | folders `infrastructure` and `presentation`; packages `drizzle-orm`, `pg` and `stripe` |
| `infrastructure` | folder `presentation` |
| `presentation` | folder `infrastructure`; packages `drizzle-orm`, `pg` and `stripe` |

- The rules recognise folders by the name of each segment of the imported path (`../application/…`, `../../infrastructure/…`). A folder or file with another name that contains it (for example `application-fee.ts`) does not count.
- `import type` from those packages is also blocked, so their types do not leak either.
- Verified with test files: all 26 forbidden imports, the shared infrastructure included, are detected and none of the allowed ones.

### Value objects

Every value object extends `ValueObject` (`src/shared/domain/value-object.ts`). Its private brand makes TypeScript compare by name: where a value object is expected, a plain object with the same shape does not fit, so you have to go through `create` and its validation cannot be skipped.

This is checked by the custom rule `architecture/value-object-extends-base` (oxlint JS plugin in `tools/oxlint/architecture.plugin.js`): every class in a `*.value-object.ts` file must extend `ValueObject`.

- It relies on the suffix: a value object in a file without `.value-object.ts` is not checked.
- It recognises the base class by the name `ValueObject`, not by the path it is imported from.
- Oxlint JS plugins are in alpha and do not follow semver: if an oxlint update breaks it, the alternative is an architecture test in Vitest.

**What it does not check** (left to review):

- That `presentation` uses only types, enums and errors from the domain, without instantiating entities or invoking their behaviour.
- That a context does not import the domain of another context.
- A new persistence or external service package: it has to be added to the rule.

## ESM modules

The project is **ESM** (`"type": "module"` in `package.json`, `module: nodenext` in `tsconfig.json`), like the Nest packages, which are only published as ESM. This has several consequences:

- **Relative imports carry the `.js` extension**, even though the source file is `.ts`. ESM does not complete paths (`./claim` does not look for `./claim.js` or `./claim/index.js`, as CommonJS did), and TypeScript does not rewrite imports when compiling. That is why you write the path of the file that will exist at runtime: `import { Claim } from './claim.js'`. When type-checking, TypeScript understands that it refers to `./claim.ts`.
- **There is no folder import either**: there is no implicit `index.js`; you import the specific file.
- **`__dirname`, `__filename` and `require` do not exist.** Use `import.meta.dirname`, `import.meta.filename` and `import`. If a CommonJS module needs to be loaded dynamically, use `createRequire`.
- **Top-level `await` is allowed** in a module (`main.ts` uses it).
- **Files that must be CommonJS** (for example, scripts for tools that do not support ESM, such as the hooks in `.claude/hooks/`) use the `.cjs` extension.

## Imports

- **Relative paths** throughout the project (`./x.js`, `../domain/x.js`), with the `.js` extension that ESM requires.
- **No aliases** for now. TypeScript enforces it: no aliases are configured, so an unconfigured one does not compile.
- **Drizzle tables are imported from the context's own file** (`./<table>.table.js`), never from `src/shared/infrastructure/database/schema.ts`.
  - The table belongs to its context. `schema.ts` only gathers the tables of all contexts for two things: so drizzle-kit generates the migrations and so `defineRelations` sees the whole schema. It is not the source of the tables, it only re-exports them.
  - Importing from `schema.ts` gives access to the tables of all contexts and makes it easy to use another context's table without noticing.
  - From `src/shared/infrastructure/database/` you do import the `Database` type (with `import type`), which represents the shared connection.
- If the `../../../` start to get annoying, the option to use is **Node subpath imports** (`#…`, the `"imports"` field in `package.json`), not `tsconfig` `paths`: TypeScript does not rewrite `paths` when compiling and Node would not know how to resolve them without extra tooling. Before adopting them, check that `nest build`, Vitest and startup resolve them.

## Regular expressions

A regular expression is hard to read: `/^[^.]+\.(.+)\.ts$/` does not say what it is for. So it always lives in a constant, and the code uses its name: `FILE_SUFFIX.exec(fileName)`.

- **The name says what it is for:** `PHONE_NUMBER_SEPARATORS`.
- **Its JSDoc says what text it matches, with an example,** as the one of `PHONE_NUMBER_SEPARATORS` in `phone-number.value-object.ts` does: the reader learns the format without reading the expression. Every one has it, even one that looks obvious, such as `LINE_BREAK`: what is obvious to whoever writes it is not to whoever reads it.
- **The constant goes at the top of the file, or inside the function** when it is built from values of the moment, such as `new RegExp` with a variable.
- **Tests too.** To check an error, prefer `toThrow(new Error('…'))` with the whole message to a regular expression.

The `no-inline-regex` rule of oxlint checks that every regular expression is in a constant with a JSDoc right above; whether the JSDoc says the right thing is for the review. It sees regular expression literals and `RegExp`, not plain strings: `text.split(',')` is not a regular expression.

## File names

- Each file carries, before `.ts`, a **suffix that says what kind of piece it contains**: `<name>.<type>.ts` (for example, `court.entity.ts`).
- The suffix is **always singular**, even if the file contains several pieces of the same kind (`reservations.relation.ts`).
- Suffixes in use:

| Suffix | Contents |
| --- | --- |
| `.entity.ts` | Entity or aggregate root |
| `.value-object.ts` | Value object |
| `.enum.ts` | TypeScript enum |
| `.type.ts` | Type definition, a type alias or an interface, with its factory if it has one (for example, the identifier types) |
| `.regex.ts` | Shared regular expression |
| `.use-case.ts` | Use case, in `application/use-cases/commands/` or `application/use-cases/queries/` |
| `.table.ts` | Drizzle table |
| `.db-schema.ts` | The context's PostgreSQL schema (`pgSchema`) |
| `.relation.ts` | The context's Drizzle relations (`defineRelationsPart`) |
| `.mapper.ts` | Translation between a table's rows and its entity, in `infrastructure/persistence/` (see "Mappers") |
| `.module.ts`, `.controller.ts`, `.service.ts` | Nest pieces |
| `.config.ts` | Reading and validating configuration |
| `.logger.ts` | A Nest logger, such as `SafeConsoleLogger` in `shared/infrastructure/logging/` |
| `.error.ts` | An expected error, extending `DomainError` (see "Errors") |
| `.filter.ts` | Nest exception filter |
| `.http-status.ts` | A context's HTTP contract: the status for each of its errors (see "Errors") |
| `.schema.ts` | An endpoint's input validation schema (Zod), in `presentation/http/` |
| `.repository.ts` | Persistence of an aggregate: the port in `domain/<aggregate>/`, the adapter in `infrastructure/persistence/` |
| `.gateway.ts` | Access to an external service: the port in `application/ports/`, the adapter in `infrastructure/` |
| `.guard.ts` | A Nest guard that decides whether a request reaches its endpoint, in `presentation/http/` |
| `.job.ts` | A scheduled job (`@Cron` of `@nestjs/schedule`) that calls a use case, in `presentation/schedule/` |
| `.query.ts` | A read query that loads no aggregate: the port in `application/ports/`, the adapter in `infrastructure/persistence/`, or in `infrastructure/` when it reads no database (`EnvironmentGetClubSettingsQuery`) |
| `.mail.ts` | An email: a `Mailable` class of `@nestjs/mail` that builds its subject and body, next to the adapter that sends it in `infrastructure/` |
| `.store.ts` | Stores and checks values that are not an aggregate, such as the reservation access tokens: the port in `application/ports/`, the adapter in `infrastructure/persistence/` |
| `.manager.ts` | Transactions and locks: the ports in `shared/application`, the adapters in `src/shared/infrastructure/database/` (see "Concurrency") |
| `.lock-key.ts` | A context's lock keys, in `application/` (see "Concurrency") |
| `.setup.ts` | Configuration applied to the Nest application at startup (`app.setup.ts`, with `configureApp`), shared by `main.ts` and the tests that start the application |
| `.spec.ts` | Test that needs nothing external (domain, controllers with mocked use cases), next to the file it tests. `pnpm test:unit` |
| `.int-spec.ts` | Integration test against the test database, next to the file it tests (see `docs/database.md`). `pnpm test:int` |
| `.e2e-spec.ts` | Test of the whole application and the test database, next to the controller whose endpoints it calls. `pnpm test:e2e` |
| `.fixtures.ts` | Functions that create test data shared by a context's tests, in `<context>/testing/` (excluded from the build) |
| `.builder.ts` | Test data builder of an entity, with its children added by `with…` methods (`buildCourt().withReservation(…)`), in `<context>/testing/builders/` (excluded from the build) |

- **The suffix says what a test needs to run, not which layer it tests**, and every test lives next to the file it tests. Tests are not mirrored in a separate tree: a second structure has to be kept in step with `src/`, and a test left behind after a move goes unnoticed. The root `test/` folder only holds shared test infrastructure, such as `test/integration/` (test database) and `test/e2e/` (starting the application).

- **`.schema.ts` is for input validation schemas** in `presentation`. That is why the database schema uses `.db-schema.ts`.
- **A port and its adapter share the suffix**, which says what kind of piece they are, never whether it is a port or an adapter: the folder says that (`domain/` or `application/` for the port, `infrastructure/` for the adapter), and the adapter's name starts with its technology (`court.repository.ts` and `drizzle-court.repository.ts`, `CourtRepository` and `DrizzleCourtRepository`). The class names carry no `Port` or `Adapter` either; their JSDoc says it in natural language: "Port that defines…" or "Adapter that implements <port> with…".
- A new kind of piece is added to this table, and to the suffix lists in `tools/oxlint/architecture.plugin.js`, when it appears.

### Automatic check (oxlint)

Two custom rules of the oxlint JS plugin check the names, with the suffix lists kept in `tools/oxlint/architecture.plugin.js`.

- **`architecture/file-suffix`**, only in `src/`: every file carries a known suffix. A few files are allowed by name without one (`main.ts` and the database roots). The root `test/` folder follows its own names and is not checked.
- **`architecture/injectable-file-suffix`**: an injectable lives in a file with an injectable suffix. The rules on unit tests (see "Testing strategy") recognise an injectable by the suffix of the file it is imported from, so they depend on this one. `@Catch()` is left out: `DomainErrorFilter` is built with `new`, not injected.
- Not checked: an injectable registered with `useFactory`, without a decorator.

## Testing strategy

**Each rule is tested once, in the layer where it lives, with the cheapest test that can really prove it.**

| Layer | What is tested | Kind of test | What is not tested there |
| --- | --- | --- | --- |
| **domain** | Every business rule: invariants, state transitions, value object validation, aggregate rules | Unit (`*.spec.ts`), no mocks | Persistence and orchestration |
| **application** (use cases) | Orchestration: what is loaded, what happens when something does not exist or already exists, what is saved, transaction and lock | Integration (`*.int-spec.ts`) with real repositories | Domain rules: one happy path showing they apply is enough |
| **infrastructure** (repositories) | What is specific to persistence: round trip of every field, query filters, upserts | Integration | Use case logic |
| **presentation** (controllers) | The HTTP contract: input validation (400), response codes and that the right use case is called | Controller test (`*.spec.ts`) with Nest and supertest, with the use cases replaced by mocks (`useMocker` with `createMock` from `@golevelup/ts-vitest`), started and closed by `useTestController()` (`test/controller/test-controller.ts`) | Business rules |

Why:

- **Use cases are not unit-tested with mocks.** They are thin, since the logic lives in the domain, so a mocked test would only check "calls `findByUuid`, then `save`": the implementation, not the behaviour, and it breaks with every refactor. Some things can only be tested against a real database, above all concurrency: two simultaneous reservations of the same slot, of which only one may succeed, which is what the lock must guarantee (see "Concurrency"). These tests get the use case from its module, compiled with the real `DatabaseModule` by `useTestModule()` (`test/integration/test-module.ts`), without starting the application: the `application` layer cannot import the adapters to build it by hand.
- **In-memory fake repositories** (they implement the port instead of simulating calls) were ruled out: they are less fragile than mocks, but they have to be maintained and test neither persistence nor locks. With a test database available, they do not pay off.
- **Repository and use case tests do not overlap.** Both reach the database, so the line is kept on purpose: the repository test checks that data is stored and read back correctly, the use case test checks the flow. For example, "a canceled reservation is not loaded" belongs to the repository, and "reserving a court that does not exist fails" to the use case.
- **One full e2e per endpoint** (`*.e2e-spec.ts`), from the request to the database, with a single happy path. It is the only test that catches wiring mistakes, such as a controller or use case missing from its module, which neither unit nor integration tests see.
- **Controller tests check that validation is wired, not each validation rule**: one valid body and one invalid body per endpoint. Together they prove that the pipe is active, that the schema is attached and that an invalid body never reaches the use case. A test per rule would only restate the schema, break whenever a limit changes and catch nothing that reading the schema does not. An endpoint that validates route parameters (`@Param('…', { schema })`) gets one more test, with an invalid value in the URL: the URL is validated by a mechanism separate from the body schema, so the body tests do not prove that URL input is validated too. As with the body, one invalid value is enough, not one test per parameter.
- **The translation of errors to HTTP is tested once, in the filter's own test** (`domain-error.filter.spec.ts`), with test errors and a test table: a mapped error answers its status with its `errorCode`, and an unmapped one answers 500. Neither the controller tests nor the contexts' tables (`*.http-status.ts`) test it error by error: that would only restate the table, which is reviewed by reading it. Not covered: that the filter is registered in `configureApp`. If that line went missing, domain errors would answer 500 and no test would notice.
- **No dedicated tests for mappers or input schemas.** Mappers are covered by the repository round trips; a mapping function with delicate logic of its own may get a unit test. Schemas are tested through the endpoint (see "Entities and value objects").
- **An expected error is checked by its class, not its message**: `toThrow(ReservationOverlapError)`. The class identifies the rule, and rewording a message does not break the test. If the error takes values, the expected error is built with them: `toThrow(new InvalidStatusForExpirationError(status))`. Vitest then compares the whole error, message included, so the test also checks that the code passed the right values; the expected message comes from the same class, so rewording it still does not break the test. The exception is a class with several messages (one per value object or entity, see "Errors"): there the class does not say which rule failed, so the test checks the message.
- **Unit tests of Nest injectables get the class from Nest**, never with `new`: `Test.createTestingModule({ providers: [TheClass, { provide: Dependency, useValue: createMock<Dependency>() }] }).compile()`, then `testingModule.get(TheClass)`, in a single `beforeAll`. A class that reads configuration imports `ConfigModule.forRoot({ isGlobal: true })` instead of building `ConfigService`. Every injectable's unit test then has the same shape, and Nest builds the class as the application does, resolving its dependencies by their tokens. Domain classes, and classes Nest does not inject (a mail class, a logger, an exception filter), are built with `new`.
  - **The instance under test is stored in `sut`** (system under test), so that among the mocks it is obvious which object the test is about.
  - **The testing module is not closed.** Compiling providers opens no connection, server or timer, so `close()` has nothing to release. Only what starts something closes it: the application of a controller test (`useTestController()`), the filter's own test and the integration tests.
  - **The mocks of the dependencies are created once**, next to `sut`, and their default return values are set in a `beforeEach`. Vitest forgets their calls before each test (`clearMocks`), but not the values a test made them return.
  - oxlint checks the first three (`architecture/unit-test-through-nest`, `architecture/sut-name`, `architecture/no-module-close-in-unit-test`), only in `*.spec.ts`: integration tests build some adapters by hand (see `docs/database.md`). They recognise an injectable by its file's suffix, which `architecture/injectable-file-suffix` guarantees (see "File names").
- **Mocks only at the boundaries the project does not control**: Stripe, email and the clock. The clock is controlled with `vi.useFakeTimers`, which only moves `Date`; `Temporal.Now`, which it does not move, with `vi.spyOn` on the function the code calls (for example `vi.spyOn(Temporal.Now, 'plainDateTimeISO')`). External services, with fake adapters behind their ports.
- **Environment variables come from one place.** `testEnvironmentVariables` (`test/test-environment.ts`) is passed with `env` by the three Vitest configs, so every worker has them and no test sets them by hand; they win over `.env`. Its values are made up, never real keys: no test calls Stripe, but its adapter reads them when it is built. A new variable that the application reads is added there.
- The resulting shape is a pyramid: a wide base of domain tests, a middle band of integration tests and few e2e tests. It follows from keeping almost all the logic in the domain.

## Pending decisions

- Where read-only queries live.
- Whether use cases implement a common interface.
- The value of `lock_timeout` (provisionally `5s`) and the domain error when it runs out (PostgreSQL code `55P03`; today it answers 500).
- How to model money: a `Money` value object (amount in minor units, as an integer, plus currency) instead of bare numbers, and where the currency comes from (fixed per club, per court, or per payment). In the database, an `integer` amount in minor units plus a `char(3)` ISO 4217 currency code; never floating point.
- Whether to keep their own types for identifiers (*branded types*) or just use `string`. Their own types prevent mixing ids, at the cost of some boilerplate; with `string`, that protection is left to care when writing the code.
