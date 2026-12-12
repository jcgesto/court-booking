---
paths:
  - "src/**/*.ts"
---

# Naming

Prepositions at the start of a value's name and articles are checked by oxlint (`architecture/noun-value-name`). These rules cover what it cannot see.

## Start from the type's name

When the value has a type whose name says what it is, its name starts from that type. A reader who knows the type then knows the value without looking it up.

❌ **AVOID** — a name made up for the occasion:

```ts
const onTheClubsAccount: Stripe.RequestOptions = { stripeAccount: payments.accountId }
const settings: GetClubSettingsQueryResult = await this.getClubSettingsQuery.execute()
```

✅ **PREFER** — the type's name, in camelCase:

```ts
const requestOptions: Stripe.RequestOptions = { stripeAccount: payments.accountId }
const clubSettings: GetClubSettingsQueryResult = await this.getClubSettingsQuery.execute()
```

Add a word only to tell apart two values of the same type in one scope, and let it say how they differ: `storedPayment` next to `payment`, `otherReservationUuid` next to `reservationUuid`.

## Name a value after what it is, not where it is used

The call that uses a value already says where it goes. A name that repeats it says nothing about the value.

❌ **AVOID** — the name says where the value is used:

```ts
const forTheEmail = this.getManagementUrl(frontendBaseUrl, message)

await this.mailer.send(ReservationConfirmedMail, { data: { managementUrl: forTheEmail } })
```

✅ **PREFER** — the name says what the value is:

```ts
const managementUrl = this.getManagementUrl(frontendBaseUrl, message)

await this.mailer.send(ReservationConfirmedMail, { data: { managementUrl } })
```
