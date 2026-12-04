---
paths:
  - "src/**/*.query.ts"
  - "src/**/application/use-cases/*.ts"
  - "src/**/presentation/http/*.controller.ts"
---
# Read operations

A read (typically a `GET` endpoint) does not load an aggregate: it protects no invariant, so it goes through a query that returns a read model shaped for its caller. Repositories are only for loading and saving aggregates.

## The query

- The port is an abstract class in `application/ports/<name>.query.ts` with a single `execute` method, and its types are named after it: `ListCourtsQuery`, `ListCourtsQueryInput`, `ListCourtsQueryResult`.
- The adapter is in `infrastructure/persistence/drizzle-<name>.query.ts` (`DrizzleListCourtsQuery`).
- The result is a plain type with only the fields the caller needs, no entities and no methods. It exposes no data the caller does not need (personal data, ids of other aggregates).
- Input and result use the application's types, never the database's: the adapter converts what the columns return (a `timestamp` read as text becomes a `Temporal.PlainDateTime`) and builds its SQL bounds from typed input (a `Temporal.PlainDate`).
- No lock and no explicit transaction: a read may be stale for an instant, and the rule is checked again by the write that depends on it.

## Who calls it

There are two ways, chosen by whether there is anything to do between the request and the query.

**The controller calls the query directly** when a use case would only forward the call: no parsing, no defaults, no rule. `GET /court` → `ListCourtsQuery`.

**A use case sits between them** when something escapes the responsibility of both the controller and the query: turning validated text into application types, applying defaults, or a small business rule. `GET /court/:courtUuid/reservation` → `ListCourtReservationsUseCase`, which turns `day` into a `Temporal.PlainDate` and, if it is missing, uses today in the club's time zone.

Start with the direct call; add the use case when such logic appears, not before.

A trivial check on the query's result may stay in the controller when it would be a use case's only content, such as answering not found when nothing matches. It is a pragmatic exception to keeping decisions out of the controller, accepted to avoid a use case that would only forward the call and look at what came back. It covers only checks that turn the result into the HTTP answer; a check that depends on the data's state or on who is asking (whether it may be shown, in which status, to whom) is a rule, and goes in a use case.

## What goes where

- **Controller**: validates the input's format with its schema (`@Query({ schema })`, `@Param(…, { schema })`) and passes it on. It may also make a trivial check on the result when that check would be a use case's only content (see "Who calls it").
- **Use case** (if any): parsing, defaults and small rules. It receives text as the controller validated it, as `ReserveCourtUseCase` does.
- **Query**: filters, orders and shapes the result. It knows nothing of defaults or of "today".

## Tests

As defined in "Testing strategy" in `docs/architecture.md`:

- The query adapter: an integration test against PostgreSQL for its filters, its order and the conversion of every returned field.
- The use case: an integration test for what it adds (the default, the parsing), not the query's filters again.
- The controller: the HTTP contract with the query or the use case mocked.
- One e2e with the happy path.
