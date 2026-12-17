---
paths:
  - "src/**/*.ts"
---

# Types

## Never widen a branded type to its primitive

A branded type is a primitive with a tag: `ReservationUuid` is `string & { readonly __brand: 'ReservationUuid' }` (`Uuid<T>` in `src/shared/domain/uuid.type.ts`). The tag is what stops a `CourtUuid` from going where a `ReservationUuid` belongs. A branded value keeps its type wherever we declare it: a return type, a property, a variable or a parameter. Declared as `string`, the signature says less than the value is, and whoever copies it copies the wrong type.

❌ **AVOID** — a return type that drops the brand of what is returned:

```ts
async execute(input: ReserveCourtAtDeskInput): Promise<string> {
  // …
  const reservationUuid: ReservationUuid = courtReservation.reservation.uuid

  return reservationUuid
}
```

✅ **PREFER** — the branded type:

```ts
async execute(input: ReserveCourtAtDeskInput): Promise<ReservationUuid> {
  // …
  const reservationUuid: ReservationUuid = courtReservation.reservation.uuid

  return reservationUuid
}
```

This is about brands only. Returning a port or an interface instead of the concrete class (a repository registered as `CourtRepository`) widens the type on purpose, to hide the implementation; a brand has no implementation to hide.

A plain `string` is still right for:

- A value that is not branded yet: input before it is validated or parsed, and test input that is invalid on purpose.
- A parameter we do not own: passing a `ReservationUuid` to Stripe's `metadata` or to `createHash` widens it in someone else's signature.
