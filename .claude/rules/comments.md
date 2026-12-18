---
paths:
  - "src/**/*.ts"
  - "test/**/*.ts"
---

# Comments

When a task ends, a hook (`.claude/hooks/guard-added-comments.cjs`) lists the comment lines added in `src/`, tests excluded, and asks to go down a ladder for each one: a better name, a function or a named boolean, a test, the fact's natural home, and only then a comment, justified in the reply. These rules show what each step looks like.

## Say it in the code first

A comment next to a condition usually explains what the condition means. A name says it where the value is used, and it cannot drift from the code the way a comment can.

❌ **AVOID** — a comment that explains the condition:

```ts
// The platform's own events come without an account. Locally, `stripe listen` forwards them too.
if (event.account !== payments.accountId) {
  return { action: InboundPaymentEventType.IGNORE }
}
```

✅ **PREFER** — a named boolean that says it:

```ts
const isClubEvent = event.account === payments.accountId

if (!isClubEvent) {
  return { action: InboundPaymentEventType.IGNORE }
}
```

## Put the reason where it belongs

A fact about a declaration goes in its JSDoc, where every reader of the declaration sees it. A fact about how the system works goes in `docs/`. A fact about a failure goes in the error's message.

❌ **AVOID** — the reason next to one of the places that use the value:

```ts
// Raw body is required for the payments webhook message validation
const app = await NestFactory.create(AppModule, { rawBody: true })
```

✅ **PREFER** — the reason in the JSDoc of the declaration that every use shares:

```ts
/**
 * Options the Nest application is created with. `rawBody` keeps the request's
 * bytes: the payments webhook verifies the signature over the exact bytes of
 * the request, which the parsed body no longer has.
 */
export const appOptions: NestApplicationOptions = { rawBody: true }
```

## Keep a comment only for what the code cannot say

A comment stays when it states a constraint from outside the code (Stripe, PostgreSQL, Nest, a regulation), a reason that is not obvious, or a TODO with what is missing.

✅ **PREFER** — a behaviour of the framework that the call does not show:

```ts
// Without it, Nest ignores SIGTERM and SIGINT, so the database pool is never closed.
app.enableShutdownHooks()
```

❌ **AVOID** — a comment that repeats the code, tells its history, speculates about the future or justifies a choice:

```ts
// Up to 24 hours before the reservation starts.
[CancellationRequester.CUSTOMER]: 24,

// Most likely discounts will be managed on the payment gateway, but TBD
if (this._gatewayPaymentId === null) {

// Provisionally situated in this use case until the need to move it appears
private getProductName(court: Court, reservation: Reservation) {

// cancel_url: params.cancelUrl, TODO: To decide in the future
```

## JSDoc says what a declaration is or does

JSDoc documents a declaration for whoever uses it. It is not a place for the reasons behind the implementation, nor for notes about how the code came to be.

A method's JSDoc first says what it does, then the `@param` lines that need explaining, as in `Reservation` (`reservation.entity.ts`). Never a lone note about a single parameter.

A JSDoc never repeats what the name and the type already say, such as the unit or the allowed values, nor says who uses the declaration: the type stays true when it changes, the prose does not.

❌ **AVOID** — a JSDoc that repeats the name and the type, and says who uses the value:

```ts
/** The duration of the club's slots in minutes: 15, 30 or 60. Use cases pass it to the domain as a SlotDuration. */
slotDurationInMinutes: SlotDurationInMinutes
```

✅ **PREFER** — no JSDoc when the name and the type say it all, and one only for what they cannot say:

```ts
slotDurationInMinutes: SlotDurationInMinutes

/** The club's account with the payment provider, which every payment and refund goes through. */
accountId: string
```

A JSDoc never starts with a tag: a block made only of `@param` or `@returns` lines says nothing about what the declaration does. `@returns` goes only where it says what the return type does not, such as what a `boolean` means (`Reservation.activate`).

❌ **AVOID** — a `@returns` that repeats the return type:

```ts
/** @returns the uuid of the reservation. */
async execute(input: ReserveCourtAtDeskInput): Promise<ReservationUuid> {
```

✅ **PREFER** — a `@returns` that explains what the type cannot:

```ts
/**
 * Activates a pending reservation once it is paid. An active or completed reservation is left as it is.
 * @returns whether this call activated it: false when it already was.
 */
activate(): boolean {
```

## Tests

A test has no comments explaining it: its name explains it.
