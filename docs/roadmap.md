# Roadmap

Pending work, grouped by priority. Each item summarises the analysis behind it and the options considered, so it can be picked up without repeating the discussion.

- **High**: blocks other work or leaves the system in a wrong state.
- **Medium**: does not break anything today, but should be done before the work it protects grows.
- **Low**: improvements with no urgency.

## High

Nothing yet.

## Medium

### Make the court's reservations private

**Problem.** `Court.activeAndPendingReservations` is a public `readonly Reservation[]`. `readonly` only stops the property being reassigned: code outside the aggregate can still `push` or `splice` the array, and can call any method of a reservation (or of its payment) directly, without going through the court. Nothing in the compiler or the lint stops it; going through the root is only a convention.

**Why it matters.** The aggregate is the consistency boundary, and only the root sees the whole, so only the root can enforce the rules over it (see "Entities and value objects" in `docs/architecture.md`). Changing a reservation directly breaks nothing today, because its methods only touch its own state. It will once there are rules across reservations (a waiting list, limits per customer) or domain events raised by the root: a change made on the child skips them silently. The lock and the save already work per aggregate (`court:<uuid>`, saving the whole court), so operations should enter through the court too.

**What the literature says.**

- Microsoft's .NET microservices guide (Order / OrderItem, eShopOnContainers): the child collection is a private field exposed as a read-only collection (`IReadOnlyCollection<OrderItem>`), additions go through a root method (`AddOrderItem`), and `myOrder.OrderItems.Add(...)` is marked as wrong. It does not prevent outside code from calling the child entity's own methods: that part is left to convention. Verified against the guide.
- Eric Evans (*Domain-Driven Design*, *DDD Reference*): outside objects may only hold references to the root; the root may pass references to internal entities for use within a single operation only; every invariant of the aggregate must hold when a change is committed. Quoted from memory, not checked against the text.
- Vaughn Vernon (*Implementing Domain-Driven Design*): ties aggregates to the Law of Demeter and *tell, don't ask*: clients ask the root for the operation instead of navigating to its children. Quoted from memory.
- Making child entities unreachable is not required by any of them. How far it can be enforced depends on the language: package-private in Java, `internal` in C#. TypeScript has neither.

**Options.**

1. **Private collection, read-only from outside** (what Microsoft's guide does). The array becomes a private field and the court exposes it as `ReadonlyArray<Reservation>`. Outside code can no longer add or remove reservations; it can still call `reservation.expire()` on an element, which stays a convention. Small change: readers of the property keep working.
2. **Option 1 plus a read-only view type.** The court keeps `Reservation` internally and exposes its reservations as an interface with their data (uuid, times, status, customer, payment) and no state-changing methods; the same for the payment inside it. `tsc` then rejects `court.reservations[0].expire()`. Cost: tests that change a reservation directly have to go through court methods or build the reservation already in the state they need (for example, the repository test that cancels a reservation and saves again); the mapper has to read through the view or get the full entity in another way.
3. **A lint rule** forbidding calls to reservation methods outside `domain/court/`. Ruled out for now: hard to express with `no-restricted-syntax` without type information, and fragile.

**Decision.** Pending.

**Done when** the agreed rule or convention is written in "Entities and value objects" in `docs/architecture.md` (and its `.es.md` twin), whichever option is chosen, including keeping it as a convention only: that the children of an aggregate change only through the root, and how the code enforces it, if it does.

## Low

Nothing yet.
